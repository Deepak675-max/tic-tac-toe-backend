import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GameModule } from '../game/game.module';
import { MatchmakingModule } from '../matchmaking/matchmaking.module';
import { MatchesModule } from '../matches/matches.module';
import { PlayersModule } from '../players/players.module';
import { GameGateway } from './game.gateway';
import { WsJwtGuard } from './ws-jwt.guard';

@Module({
  imports: [
    AuthModule,
    GameModule,
    MatchesModule,
    MatchmakingModule,
    PlayersModule,
  ],
  providers: [GameGateway, WsJwtGuard],
})
export class RealtimeModule {}
