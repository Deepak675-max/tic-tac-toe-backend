import { GameMode } from '../../common/enums/game-mode.enum';
import { MatchStatus } from '../../common/enums/match-status.enum';
import { Player } from '../../players/entities/player.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('matches')
export class Match {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: MatchStatus, default: MatchStatus.WAITING })
  status: MatchStatus;

  @Column({ type: 'enum', enum: GameMode, default: GameMode.CLASSIC })
  mode: GameMode;

  /** Per-move time limit when mode === TIMED */
  @Column({ type: 'int', nullable: true })
  turnSeconds: number | null;

  /** 9 cells: CellValue */
  @Column({ type: 'jsonb' })
  board: number[];

  /** 0 = X (player1), 1 = O (player2) */
  @Column({ type: 'int', default: 0 })
  currentPlayerIndex: number;

  /** FK: `player1_id` — do not add a separate @Column for the same FK (breaks sync). */
  @ManyToOne(() => Player, { eager: false })
  @JoinColumn({ name: 'player1_id' })
  player1: Player;

  @ManyToOne(() => Player, { nullable: true })
  @JoinColumn({ name: 'player2_id' })
  player2: Player | null;

  @ManyToOne(() => Player, { nullable: true })
  @JoinColumn({ name: 'winner_player_id' })
  winner: Player | null;

  @Column({ type: 'timestamptz', nullable: true })
  turnDeadline: Date | null;

  @Column({ type: 'varchar', length: 8, nullable: true, unique: true })
  roomCode: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
