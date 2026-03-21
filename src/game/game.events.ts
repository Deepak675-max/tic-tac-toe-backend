import { PublicMatchState } from '../matches/dto/public-match.dto';

export const MATCH_UPDATED = 'match.updated';

/** Internal: both players notified when a queue pair is created (before `joinMatch`). */
export const QUEUE_MATCHED = 'queue.matched';

/** Client listens for this on `/game` when in matchmaking queue. */
export const WS_QUEUE_MATCHED = 'queueMatched';

/** Socket.IO event name when a `move` message fails validation (emitted only to the sender). */
export const WS_MOVE_ERROR = 'moveError';

export const MOVE_ERROR_CODES = {
  MATCH_FINISHED: 'MATCH_FINISHED',
  MATCH_ABANDONED: 'MATCH_ABANDONED',
  MATCH_NOT_STARTED: 'MATCH_NOT_STARTED',
  NOT_PARTICIPANT: 'NOT_PARTICIPANT',
  NOT_YOUR_TURN: 'NOT_YOUR_TURN',
  TURN_EXPIRED: 'TURN_EXPIRED',
  CELL_OCCUPIED: 'CELL_OCCUPIED',
  INVALID_CELL: 'INVALID_CELL',
  INVALID_MOVE: 'INVALID_MOVE',
} as const;

export type MoveErrorCode =
  (typeof MOVE_ERROR_CODES)[keyof typeof MOVE_ERROR_CODES];

export interface MatchUpdatedPayload {
  matchId: string;
  state: PublicMatchState;
}

export interface QueueMatchedPayload {
  matchId: string;
  userIds: [string, string];
  state: PublicMatchState;
}

export interface MoveErrorPayload {
  matchId: string;
  code: MoveErrorCode;
  message: string;
}
