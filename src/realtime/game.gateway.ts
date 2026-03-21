import { OnEvent } from '@nestjs/event-emitter';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtPayloadUser } from '../auth/jwt.types';
import { GameMode } from '../common/enums/game-mode.enum';
import {
  MATCH_UPDATED,
  QUEUE_MATCHED,
  WS_MOVE_ERROR,
  WS_QUEUE_MATCHED,
  type MatchUpdatedPayload,
  type MoveErrorCode,
  type MoveErrorPayload,
  type QueueMatchedPayload,
} from '../game/game.events';
import { GameService } from '../game/game.service';
import { MatchmakingService } from '../matchmaking/matchmaking.service';
import { MatchesService } from '../matches/matches.service';
import { PlayersService } from '../players/players.service';
import { WsJwtGuard } from './ws-jwt.guard';

type QueueWaitMeta = { mode: GameMode; turnSeconds: number | null };

type SocketData = {
  user?: JwtPayloadUser;
  queueWait?: QueueWaitMeta;
};

type AuthedSocket = Socket & {
  data: SocketData & { user: JwtPayloadUser };
};

@WebSocketGateway({
  namespace: '/game',
  cors: { origin: '*' },
})
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly game: GameService,
    private readonly matches: MatchesService,
    private readonly matchmaking: MatchmakingService,
    private readonly players: PlayersService,
    private readonly jwt: JwtService,
  ) {}

  async handleConnection(client: Socket) {
    const token =
      typeof client.handshake.auth?.token === 'string'
        ? client.handshake.auth.token
        : undefined;
    const authHeader = client.handshake.headers?.authorization;
    const bearer =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : undefined;
    const raw = token ?? bearer;
    if (!raw) {
      return;
    }
    try {
      const payload = this.jwt.verify<JwtPayloadUser>(raw);
      await client.join(`user:${payload.sub}`);
      (client.data as SocketData).user = payload;
    } catch {
      /* guarded handlers still validate; room join skipped if token invalid */
    }
  }

  handleDisconnect(client: Socket) {
    const data = client.data as SocketData;
    const userId = data.user?.sub;
    const q = data.queueWait;
    if (userId && q) {
      void this.matchmaking.leaveQueue(userId, q.mode, q.turnSeconds);
    }
    data.queueWait = undefined;
  }

  @OnEvent(MATCH_UPDATED)
  handleMatchUpdated(payload: MatchUpdatedPayload) {
    this.server.to(`match:${payload.matchId}`).emit('state', payload.state);
  }

  @OnEvent(QUEUE_MATCHED)
  handleQueueMatched(payload: QueueMatchedPayload) {
    const out = { matchId: payload.matchId, state: payload.state };
    /* Defer so we never emit during the same stack as joinQueue ack handling
       (some clients miss events delivered synchronously inside that path). */
    setImmediate(() => {
      for (const uid of payload.userIds) {
        this.server.to(`user:${uid}`).emit(WS_QUEUE_MATCHED, out);
      }
    });
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('joinQueue')
  async onJoinQueue(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { mode?: GameMode; turnSeconds?: number },
  ) {
    const mode = body?.mode;
    if (mode !== GameMode.CLASSIC && mode !== GameMode.TIMED) {
      throw new WsException('mode required (classic | timed)');
    }
    const user = client.data.user;
    await client.join(`user:${user.sub}`);
    const player = await this.players.findById(user.sub);
    const turn = mode === GameMode.TIMED ? (body.turnSeconds ?? 30) : null;
    const result = await this.matchmaking.joinQueue(player, mode, turn);
    if (result.status === 'waiting') {
      (client.data as SocketData).queueWait = { mode, turnSeconds: turn };
      return { status: 'waiting' as const };
    }
    (client.data as SocketData).queueWait = undefined;
    const state = await this.game.getPublicState(result.matchId);
    const out = { matchId: result.matchId, state };
    /* Belt-and-suspenders: notify both user rooms from this process tick so the
       player who was waiting always gets queueMatched even if @OnEvent delivery fails. */
    setImmediate(() => {
      const ids = [state.player1.id, state.player2?.id].filter(
        (id): id is string => Boolean(id),
      );
      for (const uid of ids) {
        this.server.to(`user:${uid}`).emit(WS_QUEUE_MATCHED, out);
      }
    });
    return {
      status: 'matched' as const,
      matchId: result.matchId,
      state,
    };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('leaveQueue')
  async onLeaveQueue(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { mode?: GameMode; turnSeconds?: number },
  ) {
    const mode = body?.mode;
    if (mode !== GameMode.CLASSIC && mode !== GameMode.TIMED) {
      throw new WsException('mode required (classic | timed)');
    }
    const user = client.data.user;
    const turn = mode === GameMode.TIMED ? (body.turnSeconds ?? 30) : null;
    await this.matchmaking.leaveQueue(user.sub, mode, turn);
    (client.data as SocketData).queueWait = undefined;
    return { ok: true as const };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('joinMatch')
  async joinMatch(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { matchId?: string },
  ) {
    const user = client.data.user;
    const matchId = body?.matchId;
    if (!matchId) {
      throw new WsException('matchId required');
    }
    const m = await this.matches.findById(matchId);
    if (m.player1.id !== user.sub && m.player2?.id !== user.sub) {
      throw new WsException('Forbidden');
    }
    await client.join(`match:${matchId}`);
    const state = await this.game.getStateForPlayer(matchId, user.sub);
    return { event: 'joined', state };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('move')
  async onMove(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { matchId?: string; row?: number; col?: number },
  ) {
    const user = client.data.user;
    const matchId = body?.matchId;
    if (
      !matchId ||
      typeof body.row !== 'number' ||
      typeof body.col !== 'number'
    ) {
      throw new WsException('matchId, row, col required');
    }
    try {
      const state = await this.game.applyMove(
        matchId,
        user.sub,
        body.row,
        body.col,
      );
      return { status: 'ok', state };
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        const { code, message } = extractHttpMoveError(error);
        const payload: MoveErrorPayload = {
          matchId,
          code: code as MoveErrorCode,
          message,
        };
        client.emit(WS_MOVE_ERROR, payload);
        return { status: 'error', code, message };
      }
      throw error;
    }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('leaveMatch')
  async leaveMatch(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { matchId?: string },
  ) {
    const matchId = body?.matchId;
    if (!matchId) {
      throw new WsException('matchId required');
    }
    await client.leave(`match:${matchId}`);
    return { ok: true };
  }
}

function extractHttpMoveError(exception: HttpException): {
  code: string;
  message: string;
} {
  const res = exception.getResponse();
  if (typeof res === 'object' && res !== null && 'code' in res) {
    const r = res as { message?: string | string[]; code?: string };
    const message = Array.isArray(r.message)
      ? r.message.join(', ')
      : (r.message ?? exception.message);
    return { code: r.code ?? 'BAD_REQUEST', message };
  }
  if (typeof res === 'string') {
    return { code: 'BAD_REQUEST', message: res };
  }
  return { code: 'BAD_REQUEST', message: exception.message };
}
