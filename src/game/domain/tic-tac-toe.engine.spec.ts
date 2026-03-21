import { CellValue } from '../../common/enums/cell-value.enum';
import {
  applyMove,
  boardFromNumbers,
  evaluateOutcome,
  rowColToIndex,
} from './tic-tac-toe.engine';
import { InvalidMoveError } from './tic-tac-toe.types';

describe('TicTacToeEngine', () => {
  it('detects row win', () => {
    const b = boardFromNumbers([1, 1, 1, 0, 2, 0, 0, 0, 2]);
    expect(evaluateOutcome(b)).toEqual({
      type: 'win',
      winner: CellValue.X,
    });
  });

  it('detects diagonal win for O', () => {
    const b = boardFromNumbers([1, 1, 2, 0, 2, 0, 2, 0, 0]);
    expect(evaluateOutcome(b)).toEqual({
      type: 'win',
      winner: CellValue.O,
    });
  });

  it('rejects move on occupied cell', () => {
    const b = boardFromNumbers([1, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(() => applyMove(b, 0, CellValue.O)).toThrow(InvalidMoveError);
  });

  it('maps row/col to index', () => {
    expect(rowColToIndex(1, 2)).toBe(5);
  });
});
