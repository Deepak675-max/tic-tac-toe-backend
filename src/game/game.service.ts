import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CellValue } from '../common/enums/cell-value.enum';
import { GameMode } from '../common/enums/game-mode.enum';
import { MatchStatus } from '../common/enums/match-status.enum';
import {
  applyMove,
  boardFromNumbers,
  evaluateOutcome,
  rowColToIndex,
  toNumberArray,
} from './domain/tic-tac-toe.engine';
import type { Board } from './domain/tic-tac-toe.types';
import { InvalidMoveError } from './domain/tic-tac-toe.types';
import {
  MATCH_UPDATED,
  MatchUpdatedPayload,
  MOVE_ERROR_CODES,
  type MoveErrorCode,
} from './game.events';
import { Match } from '../matches/entities/match.entity';
import { MatchesService } from '../matches/matches.service';
import { PlayersService } from '../players/players.service';

@Injectable()
export class GameService {
  constructor(
    private readonly matches: MatchesService,
    private readonly players: PlayersService,
    private readonly events: EventEmitter2,
  ) {}

  async getPublicState(matchId: string) {
    let match = await this.matches.findById(matchId);
    match = await this.resolveTimedForfeitIfNeeded(match);
    return this.matches.toPublicState(match);
  }

  async getStateForPlayer(matchId: string, playerId: string) {
    let match = await this.matches.findById(matchId);
    if (match.player1.id !== playerId && match.player2?.id !== playerId) {
      throw new ForbiddenException('Not a participant');
    }
    match = await this.resolveTimedForfeitIfNeeded(match);
    return this.matches.toPublicState(match);
  }

  async applyMove(matchId: string, playerId: string, row: number, col: number) {
    let match = await this.matches.findById(matchId);
    match = await this.resolveTimedForfeitIfNeeded(match);
    if (match.status === MatchStatus.FINISHED) {
      throw this.moveException(
        MOVE_ERROR_CODES.MATCH_FINISHED,
        'Match has already ended',
      );
    }
    if (match.status === MatchStatus.ABANDONED) {
      throw this.moveException(
        MOVE_ERROR_CODES.MATCH_ABANDONED,
        'Match was abandoned',
      );
    }
    if (match.status === MatchStatus.WAITING) {
      throw this.moveException(
        MOVE_ERROR_CODES.MATCH_NOT_STARTED,
        'Match has not started yet',
      );
    }
    if (match.status !== MatchStatus.PLAYING) {
      throw this.moveException(
        MOVE_ERROR_CODES.MATCH_NOT_STARTED,
        'Match is not active',
      );
    }
    const participant = this.getParticipantIndex(match, playerId);
    if (participant === null) {
      throw new ForbiddenException({
        message: 'Not a player in this match',
        code: MOVE_ERROR_CODES.NOT_PARTICIPANT,
      });
    }
    if (match.currentPlayerIndex !== participant) {
      throw this.moveException(MOVE_ERROR_CODES.NOT_YOUR_TURN, 'Not your turn');
    }
    if (
      match.mode === GameMode.TIMED &&
      match.turnDeadline &&
      new Date() > match.turnDeadline
    ) {
      return this.matches.toPublicState(
        await this.resolveTimedForfeitIfNeeded(match),
      );
    }
    const mark = participant === 0 ? CellValue.X : CellValue.O;
    let board: Board;
    try {
      board = boardFromNumbers(match.board);
      const idx = rowColToIndex(row, col);
      board = applyMove(board, idx, mark);
    } catch (e) {
      if (e instanceof InvalidMoveError) {
        const { code, message } = this.invalidMoveToCode(e);
        throw this.moveException(code, message);
      }
      throw e;
    }
    const outcome = evaluateOutcome(board);
    match.board = toNumberArray(board);
    if (outcome.type === 'ongoing') {
      match.currentPlayerIndex = match.currentPlayerIndex === 0 ? 1 : 0;
      if (match.mode === GameMode.TIMED && match.turnSeconds) {
        match.turnDeadline = new Date(Date.now() + match.turnSeconds * 1000);
      }
    } else {
      match.status = MatchStatus.FINISHED;
      match.turnDeadline = null;
      if (outcome.type === 'draw') {
        match.winner = null;
      } else {
        const winnerPlayerId =
          outcome.winner === CellValue.X ? match.player1.id : match.player2!.id;
        match.winner = await this.players.findById(winnerPlayerId);
        const loserId =
          outcome.winner === CellValue.X ? match.player2!.id : match.player1.id;
        await this.players.recordWin(winnerPlayerId);
        await this.players.recordLoss(loserId);
      }
    }
    await this.matches.save(match);
    const withRels = await this.matches.findById(matchId);
    this.emitUpdated(withRels);
    return this.matches.toPublicState(withRels);
  }

  async joinRoomByCode(playerId: string, roomCode: string) {
    const code = roomCode.trim().toUpperCase();
    const match = await this.matches.findByRoomCode(code);
    if (!match) {
      throw new BadRequestException('Room not found');
    }
    if (match.status !== MatchStatus.WAITING) {
      throw new BadRequestException('Room is not joinable');
    }
    if (match.player1.id === playerId) {
      throw new BadRequestException('Already in this room as host');
    }
    if (match.player2) {
      throw new BadRequestException('Room is full');
    }
    match.player2 = await this.players.findById(playerId);
    match.status = MatchStatus.PLAYING;
    if (match.mode === GameMode.TIMED && match.turnSeconds) {
      match.turnDeadline = new Date(Date.now() + match.turnSeconds * 1000);
    }
    await this.matches.save(match);
    const withRels = await this.matches.findById(match.id);
    this.emitUpdated(withRels);
    return this.matches.toPublicState(withRels);
  }

  private moveException(code: MoveErrorCode, message: string) {
    return new BadRequestException({ message, code });
  }

  private invalidMoveToCode(e: InvalidMoveError): {
    code: MoveErrorCode;
    message: string;
  } {
    const msg = e.message;
    if (msg === 'Cell occupied') {
      return { code: MOVE_ERROR_CODES.CELL_OCCUPIED, message: msg };
    }
    if (
      msg === 'Index out of range' ||
      msg === 'Row/col out of range' ||
      msg === 'Invalid cell value'
    ) {
      return { code: MOVE_ERROR_CODES.INVALID_CELL, message: msg };
    }
    return { code: MOVE_ERROR_CODES.INVALID_MOVE, message: msg };
  }

  private getParticipantIndex(match: Match, playerId: string): 0 | 1 | null {
    if (match.player1.id === playerId) {
      return 0;
    }
    if (match.player2?.id === playerId) {
      return 1;
    }
    return null;
  }

  private async resolveTimedForfeitIfNeeded(match: Match): Promise<Match> {
    if (match.mode !== GameMode.TIMED || match.status !== MatchStatus.PLAYING) {
      return match;
    }
    if (!match.turnDeadline || new Date() <= match.turnDeadline) {
      return match;
    }
    const loserId =
      match.currentPlayerIndex === 0 ? match.player1.id : match.player2!.id;
    const winnerId =
      match.currentPlayerIndex === 0 ? match.player2!.id : match.player1.id;
    match.status = MatchStatus.FINISHED;
    match.winner = await this.players.findById(winnerId);
    match.turnDeadline = null;
    await this.players.recordWin(winnerId);
    await this.players.recordLoss(loserId);
    await this.matches.save(match);
    const reloaded = await this.matches.findById(match.id);
    this.emitUpdated(reloaded);
    return reloaded;
  }

  private emitUpdated(match: Match) {
    const payload: MatchUpdatedPayload = {
      matchId: match.id,
      state: this.matches.toPublicState(match),
    };
    this.events.emit(MATCH_UPDATED, payload);
  }
}
