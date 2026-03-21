import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module';
import { PlayersModule } from '../players/players.module';
import { GameService } from './game.service';

@Module({
  imports: [MatchesModule, PlayersModule],
  providers: [GameService],
  exports: [GameService],
})
export class GameModule {}
