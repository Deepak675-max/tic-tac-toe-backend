import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { GameMode } from '../../common/enums/game-mode.enum';

export class JoinQueueDto {
  @IsEnum(GameMode)
  mode!: GameMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(120)
  turnSeconds?: number;
}

export class CreateRoomDto {
  @IsEnum(GameMode)
  mode!: GameMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(120)
  turnSeconds?: number;
}

export class JoinRoomDto {
  @IsString()
  @Length(4, 8)
  roomCode!: string;
}
