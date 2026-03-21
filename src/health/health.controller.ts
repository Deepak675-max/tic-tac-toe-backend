import { Controller, Get, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.tokens';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService,
  ) {}

  @Get()
  async ping() {
    const redisVia = this.config.get<string | undefined>('redis.url')
      ? 'url'
      : 'host';
    try {
      const pong = await this.redis.ping();
      return {
        status: 'ok',
        ts: new Date().toISOString(),
        redis: pong === 'PONG' ? 'connected' : 'unexpected',
        redisVia,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return {
        status: 'degraded',
        ts: new Date().toISOString(),
        redis: 'error',
        redisVia,
        redisError: message,
      };
    }
  }
}
