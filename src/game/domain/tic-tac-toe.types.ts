import { CellValue } from '../../common/enums/cell-value.enum';

export type Board = readonly [
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
  CellValue,
];

export type GameOutcome =
  | { type: 'ongoing' }
  | { type: 'win'; winner: CellValue.X | CellValue.O }
  | { type: 'draw' };

export class InvalidMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMoveError';
  }
}
