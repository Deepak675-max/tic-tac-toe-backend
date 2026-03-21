import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { GameMode } from '../common/enums/game-mode.enum';
import { MatchStatus } from '../common/enums/match-status.enum';
import { emptyBoard } from '../game/domain/tic-tac-toe.engine';
import { Player } from '../players/entities/player.entity';
import { PublicMatchState } from './dto/public-match.dto';
import { Match } from './entities/match.entity';

@Injectable()
export class MatchesService {
  constructor(
    @InjectRepository(Match)
    private readonly matches: Repository<Match>,
  ) {}

  async createWaitingRoom(
    host: Player,
    mode: GameMode,
    turnSeconds: number | null,
    roomCode: string,
  ): Promise<Match> {
    const match = this.matches.create({
      status: MatchStatus.WAITING,
      mode,
      turnSeconds: mode === GameMode.TIMED ? turnSeconds : null,
      board: [...emptyBoard()],
      currentPlayerIndex: 0,
      player1: host,
      player2: null,
      winner: null,
      turnDeadline: null,
      roomCode,
    });
    return this.matches.save(match);
  }

  async createPair(
    p1: Player,
    p2: Player,
    mode: GameMode,
    turnSeconds: number | null,
  ): Promise<Match> {
    const ts = mode === GameMode.TIMED ? (turnSeconds ?? 30) : null;
    const deadline = ts !== null ? new Date(Date.now() + ts * 1000) : null;
    const match = this.matches.create({
      status: MatchStatus.PLAYING,
      mode,
      turnSeconds: ts,
      board: [...emptyBoard()],
      currentPlayerIndex: 0,
      player1: p1,
      player2: p2,
      winner: null,
      turnDeadline: deadline,
      roomCode: null,
    });
    return this.matches.save(match);
  }

  async findById(id: string): Promise<Match> {
    const m = await this.matches
      .createQueryBuilder('match')
      .leftJoinAndSelect('match.player1', 'player1')
      .leftJoinAndSelect('match.player2', 'player2')
      .leftJoinAndSelect('match.winner', 'winner')
      .where('match.id = :id', { id })
      .getOne();
    if (!m) {
      throw new NotFoundException('Match not found');
    }
    return m;
  }

  async findByRoomCode(code: string): Promise<Match | null> {
    return this.matches
      .createQueryBuilder('match')
      .leftJoinAndSelect('match.player1', 'player1')
      .leftJoinAndSelect('match.player2', 'player2')
      .where('match.roomCode = :code', { code: code.toUpperCase() })
      .getOne();
  }

  async save(match: Match): Promise<Match> {
    return this.matches.save(match);
  }

  toPublicState(m: Match): PublicMatchState {
    return {
      id: m.id,
      status: m.status,
      mode: m.mode,
      turnSeconds: m.turnSeconds,
      board: m.board,
      currentPlayerIndex: m.currentPlayerIndex,
      player1: {
        id: m.player1.id,
        username: m.player1.username ?? '',
      },
      player2: m.player2
        ? {
            id: m.player2.id,
            username: m.player2.username ?? '',
          }
        : null,
      winnerPlayerId: m.winner?.id ?? null,
      turnDeadline: m.turnDeadline?.toISOString() ?? null,
      roomCode: m.roomCode,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  /**
   * Queue pairing creates matches with `roomCode = null`. The first player in
   * a pair is removed from Redis when the second pairs; they discover the match
   * by polling — this query lets them see it without re-entering the Redis queue.
   */
  async findActiveQueueMatchForPlayer(
    playerId: string,
    mode: GameMode,
    turnSeconds: number | null,
  ): Promise<Match | null> {
    const qb = this.matches
      .createQueryBuilder('match')
      .leftJoin('match.player1', 'p1')
      .leftJoin('match.player2', 'p2')
      .where('match.roomCode IS NULL')
      .andWhere('match.mode = :mode', { mode })
      .andWhere('match.status IN (:...st)', {
        st: [MatchStatus.PLAYING, MatchStatus.WAITING],
      })
      .andWhere(
        new Brackets((b) => {
          b.where('p1.id = :pid', { pid: playerId }).orWhere('p2.id = :pid', {
            pid: playerId,
          });
        }),
      );

    if (mode === GameMode.CLASSIC) {
      qb.andWhere('match.turnSeconds IS NULL');
    } else {
      const ts = turnSeconds ?? 30;
      qb.andWhere('match.turnSeconds = :ts', { ts });
    }

    return qb.orderBy('match.updatedAt', 'DESC').getOne();
  }

  async findForPlayer(
    playerId: string,
    limit = 50,
  ): Promise<PublicMatchState[]> {
    const take = Math.min(100, Math.max(1, limit));
    const rows = await this.matches
      .createQueryBuilder('match')
      .leftJoinAndSelect('match.player1', 'player1')
      .leftJoinAndSelect('match.player2', 'player2')
      .leftJoinAndSelect('match.winner', 'winner')
      .where('(match.player1_id = :pid OR match.player2_id = :pid)', {
        pid: playerId,
      })
      .orderBy('match.updatedAt', 'DESC')
      .take(take)
      .getMany();
    return rows.map((m) => this.toPublicState(m));
  }

  async listOpenRooms(limit = 50): Promise<PublicMatchState[]> {
    const rows = await this.matches
      .createQueryBuilder('match')
      .leftJoinAndSelect('match.player1', 'player1')
      .leftJoinAndSelect('match.player2', 'player2')
      .where('match.status = :status', { status: MatchStatus.WAITING })
      .orderBy('match.createdAt', 'DESC')
      .take(limit)
      .getMany();
    return rows.map((m) => this.toPublicState(m));
  }
}
