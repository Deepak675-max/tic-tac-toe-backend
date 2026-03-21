import { Global, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.tokens';

const logger = new Logger('RedisModule');

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string | undefined>('redis.url');
        const host = config.get<string>('redis.host');
        const port = config.get<number>('redis.port');
        const tls = config.get<boolean>('redis.tls');
        const client = url
          ? new Redis(url, { maxRetriesPerRequest: 3 })
          : new Redis({
              host,
              port,
              password: config.get<string | undefined>('redis.password') || undefined,
              username: config.get<string | undefined>('redis.username') || undefined,
              tls: tls ? {} : undefined,
              maxRetriesPerRequest: 3,
            });

        client.on('ready', () => {
          if (url) {
            logger.log('Redis ready (connected via REDIS_URL)');
          } else {
            logger.log(
              `Redis ready (connected to ${host}:${port}${tls ? ', TLS' : ''})`,
            );
          }
        });
        client.on('error', (err: Error) => {
          logger.error(err.message);
        });

        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
