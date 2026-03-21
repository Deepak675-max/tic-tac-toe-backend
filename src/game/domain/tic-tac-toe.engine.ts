import { CellValue } from '../../common/enums/cell-value.enum';
import { Board, GameOutcome, InvalidMoveError } from './tic-tac-toe.types';

const WIN_LINES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function emptyBoard(): Board {
  return [
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
    CellValue.Empty,
  ];
}

export function boardFromNumbers(cells: number[]): Board {
  if (cells.length !== 9) {
    throw new InvalidMoveError('Board must have 9 cells');
  }
  return cells.map((c) => {
    if (c !== 0 && c !== 1 && c !== 2) {
      throw new InvalidMoveError('Invalid cell value');
    }
    return c as CellValue;
  }) as unknown as Board;
}

export function toNumberArray(board: Board): number[] {
  return [...board];
}

export function evaluateOutcome(board: Board): GameOutcome {
  for (const [a, b, c] of WIN_LINES) {
    const v = board[a];
    if (
      v !== CellValue.Empty &&
      v === board[b] &&
      v === board[c] &&
      (v === CellValue.X || v === CellValue.O)
    ) {
      return { type: 'win', winner: v };
    }
  }
  if (board.every((cell) => cell !== CellValue.Empty)) {
    return { type: 'draw' };
  }
  return { type: 'ongoing' };
}

export function applyMove(
  board: Board,
  index: number,
  mark: CellValue.X | CellValue.O,
): Board {
  if (index < 0 || index > 8) {
    throw new InvalidMoveError('Index out of range');
  }
  if (board[index] !== CellValue.Empty) {
    throw new InvalidMoveError('Cell occupied');
  }
  const next = [...board] as CellValue[];
  next[index] = mark;
  return next as unknown as Board;
}

export function rowColToIndex(row: number, col: number): number {
  if (row < 0 || row > 2 || col < 0 || col > 2) {
    throw new InvalidMoveError('Row/col out of range');
  }
  return row * 3 + col;
}
