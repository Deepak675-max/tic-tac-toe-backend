import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration';
import { AuthModule } from './auth/auth.module';
import { GameModule } from './game/game.module';
import { HealthController } from './health/health.controller';
import { LeaderboardController } from './leaderboard/leaderboard.controller';
import { MatchmakingModule } from './matchmaking/matchmaking.module';
import { MatchesController } from './matches/matches.controller';
import { MatchesModule } from './matches/matches.module';
import { PlayersModule } from './players/players.module';
import { RedisModule } from './redis/redis.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const ssl = config.get<boolean>('database.ssl');
        return {
          type: 'postgres',
          host: config.get<string>('database.host'),
          port: config.get<number>('database.port'),
          username: config.get<string>('database.username'),
          password: config.get<string>('database.password'),
          database: config.get<string>('database.name'),
          autoLoadEntities: true,
          synchronize: config.get<boolean>('typeorm.synchronize'),
          ...(ssl && {
            ssl: {
              rejectUnauthorized: config.get<boolean>(
                'database.sslRejectUnauthorized',
              ),
            },
          }),
        };
      },
    }),
    RedisModule,
    PlayersModule,
    MatchesModule,
    AuthModule,
    GameModule,
    MatchmakingModule,
    RealtimeModule,
  ],
  controllers: [HealthController, LeaderboardController, MatchesController],
})
export class AppModule {}
