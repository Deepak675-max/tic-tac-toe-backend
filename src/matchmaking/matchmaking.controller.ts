import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, JwtAuthGuard, type JwtPayloadUser } from '../auth';
import { GameMode } from '../common/enums/game-mode.enum';
import { GameService } from '../game/game.service';
import { MatchesService } from '../matches/matches.service';
import { PlayersService } from '../players/players.service';
import {
  CreateRoomDto,
  JoinQueueDto,
  JoinRoomDto,
} from './dto/matchmaking.dto';
import { MatchmakingService } from './matchmaking.service';

@Controller('matchmaking')
export class MatchmakingController {
  constructor(
    private readonly matchmaking: MatchmakingService,
    private readonly matches: MatchesService,
    private readonly game: GameService,
    private readonly players: PlayersService,
  ) {}

  @Get('rooms')
  async listRooms() {
    return this.matches.listOpenRooms();
  }

  /**
   * Lets a client that is waiting in the quick-match queue discover a pairing
   * without relying only on the `queueMatched` socket (polling fallback).
   */
  @Get('queue/active')
  @UseGuards(JwtAuthGuard)
  async activeQueue(
    @CurrentUser() user: JwtPayloadUser,
    @Query('mode') modeRaw: string,
    @Query('turnSeconds') turnSecondsRaw?: string,
  ) {
    const mode =
      modeRaw === GameMode.TIMED
        ? GameMode.TIMED
        : modeRaw === GameMode.CLASSIC
          ? GameMode.CLASSIC
          : null;
    if (!mode) {
      throw new BadRequestException('mode must be classic or timed');
    }
    const turn =
      mode === GameMode.TIMED
        ? Math.min(
            120,
            Math.max(5, parseInt(turnSecondsRaw ?? '30', 10) || 30),
          )
        : null;
    const match = await this.matches.findActiveQueueMatchForPlayer(
      user.sub,
      mode,
      turn,
    );
    if (!match) {
      return { status: 'waiting' as const };
    }
    const state = await this.game.getPublicState(match.id);
    return {
      status: 'matched' as const,
      matchId: match.id,
      state,
    };
  }

  /** Clears this account from every quick-match Redis list (stale entries on Redis Cloud). */
  @Post('queue/leave-all')
  @UseGuards(JwtAuthGuard)
  async leaveAllQueues(@CurrentUser() user: JwtPayloadUser) {
    await this.matchmaking.leaveAllQueues(user.sub);
    return { ok: true as const };
  }

  @Post('queue/join')
  @UseGuards(JwtAuthGuard)
  async joinQueue(
    @CurrentUser() user: JwtPayloadUser,
    @Body() dto: JoinQueueDto,
  ) {
    const player = await this.players.findById(user.sub);
    const turn = dto.mode === GameMode.TIMED ? (dto.turnSeconds ?? 30) : null;
    const result = await this.matchmaking.joinQueue(player, dto.mode, turn);
    if (result.status === 'waiting') {
      return { status: 'waiting' as const };
    }
    const state = await this.game.getPublicState(result.matchId);
    return { status: 'matched' as const, matchId: result.matchId, state };
  }

  @Post('rooms')
  @UseGuards(JwtAuthGuard)
  async createRoom(
    @CurrentUser() user: JwtPayloadUser,
    @Body() dto: CreateRoomDto,
  ) {
    const player = await this.players.findById(user.sub);
    const turn = dto.mode === GameMode.TIMED ? (dto.turnSeconds ?? 30) : null;
    return this.matchmaking.createPrivateRoom(player, dto.mode, turn);
  }

  @Post('rooms/join')
  @UseGuards(JwtAuthGuard)
  async joinRoom(
    @CurrentUser() user: JwtPayloadUser,
    @Body() dto: JoinRoomDto,
  ) {
    return this.game.joinRoomByCode(user.sub, dto.roomCode);
  }
}
