import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Redis from 'ioredis';
import { GameMode } from '../common/enums/game-mode.enum';
import {
  MATCH_UPDATED,
  QUEUE_MATCHED,
  MatchUpdatedPayload,
  type QueueMatchedPayload,
} from '../game/game.events';
import { MatchesService } from '../matches/matches.service';
import { Player } from '../players/entities/player.entity';
import { PlayersService } from '../players/players.service';
import { REDIS_CLIENT } from '../redis/redis.tokens';

const PAIR_SCRIPT = `
local key = KEYS[1]
local pid = ARGV[1]
local opp = redis.call('RPOP', key)
if not opp then
  redis.call('LPUSH', key, pid)
  return nil
end
if opp == pid then
  redis.call('LPUSH', key, pid)
  return nil
end
return opp
`;

function queueKey(mode: GameMode, turnSeconds: number | null): string {
  if (mode === GameMode.CLASSIC) {
    return 'mm:queue:classic';
  }
  const ts = turnSeconds ?? 30;
  return `mm:queue:timed:${ts}`;
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}

export type JoinQueueResult =
  | { status: 'waiting' }
  | { status: 'matched'; matchId: string };

@Injectable()
export class MatchmakingService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly matches: MatchesService,
    private readonly players: PlayersService,
    private readonly events: EventEmitter2,
  ) {}

  async joinQueue(
    player: Player,
    mode: GameMode,
    turnSeconds: number | null,
  ): Promise<JoinQueueResult> {
    const alreadyPaired = await this.matches.findActiveQueueMatchForPlayer(
      player.id,
      mode,
      turnSeconds,
    );
    if (alreadyPaired) {
      return { status: 'matched', matchId: alreadyPaired.id };
    }

    /* Drop this player from every queue key first (stale Cloud entries, wrong mode,
       duplicate LPUSH) so we never pair against ghosts left from old sessions. */
    await this.leaveAllQueues(player.id);

    const key = queueKey(mode, turnSeconds);
    const raw = await this.redis.eval(PAIR_SCRIPT, 1, key, player.id);
    if (raw === null || raw === undefined) {
      return { status: 'waiting' };
    }
    let opponentId: string;
    if (typeof raw === 'string') {
      opponentId = raw;
    } else if (Buffer.isBuffer(raw)) {
      opponentId = raw.toString('utf8');
    } else {
      throw new Error('Unexpected matchmaking queue payload');
    }
    const opponent = await this.players.findById(opponentId);
    const ts = mode === GameMode.TIMED ? (turnSeconds ?? 30) : null;
    const match = await this.matches.createPair(player, opponent, mode, ts);
    const withRels = await this.matches.findById(match.id);
    const state = this.matches.toPublicState(withRels);
    const payload: MatchUpdatedPayload = {
      matchId: match.id,
      state,
    };
    this.events.emit(MATCH_UPDATED, payload);
    const queuePayload: QueueMatchedPayload = {
      matchId: match.id,
      userIds: [player.id, opponent.id],
      state,
    };
    this.events.emit(QUEUE_MATCHED, queuePayload);
    return { status: 'matched', matchId: match.id };
  }

  /**
   * Remove a player from the Redis quick-match list (all copies). Call when they
   * stop searching, disconnect, or navigate away — otherwise their id stays in
   * the queue forever and can be paired without them clicking again.
   */
  async leaveQueue(
    playerId: string,
    mode: GameMode,
    turnSeconds: number | null,
  ): Promise<void> {
    const key = queueKey(mode, turnSeconds);
    await this.redis.lrem(key, 0, playerId);
  }

  /**
   * Remove this player id from classic and all timed queue lists (SCAN).
   * Call on login / app load so Redis Cloud does not keep stale ids that get
   * RPOP'd when someone else queues — which looked like "they never clicked search".
   */
  async leaveAllQueues(playerId: string): Promise<void> {
    await this.redis.lrem('mm:queue:classic', 0, playerId);
    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        'mm:queue:timed:*',
        'COUNT',
        100,
      );
      cursor = nextCursor;
      for (const key of keys) {
        await this.redis.lrem(key, 0, playerId);
      }
    } while (cursor !== '0');
  }

  async createPrivateRoom(
    host: Player,
    mode: GameMode,
    turnSeconds: number | null,
  ): Promise<{ roomCode: string; matchId: string }> {
    const ts = mode === GameMode.TIMED ? (turnSeconds ?? 30) : null;
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = randomRoomCode();
      const existing = await this.matches.findByRoomCode(code);
      if (existing) {
        continue;
      }
      const match = await this.matches.createWaitingRoom(host, mode, ts, code);
      return { roomCode: code, matchId: match.id };
    }
    throw new Error('Could not allocate room code');
  }
}
