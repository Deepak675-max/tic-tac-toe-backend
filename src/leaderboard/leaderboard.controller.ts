import { Controller, Get, Query } from '@nestjs/common';
import { PlayersService } from '../players/players.service';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly players: PlayersService) {}

  @Get()
  async list(@Query('limit') limit?: string) {
    const n = Math.min(100, Math.max(1, parseInt(limit ?? '50', 10) || 50));
    return this.players.leaderboard(n);
  }
}
