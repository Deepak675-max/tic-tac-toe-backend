import { GameMode } from '../../common/enums/game-mode.enum';
import { MatchStatus } from '../../common/enums/match-status.enum';

export interface PublicPlayerRef {
  id: string;
  username: string;
}

export interface PublicMatchState {
  id: string;
  status: MatchStatus;
  mode: GameMode;
  turnSeconds: number | null;
  board: number[];
  currentPlayerIndex: number;
  player1: PublicPlayerRef;
  player2: PublicPlayerRef | null;
  winnerPlayerId: string | null;
  turnDeadline: string | null;
  roomCode: string | null;
  createdAt: string;
  updatedAt: string;
}
