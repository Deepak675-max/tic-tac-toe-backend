import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, JwtAuthGuard, type JwtPayloadUser } from '../auth';
import { GameService } from '../game/game.service';
import { MatchesService } from './matches.service';

@Controller('matches')
export class MatchesController {
  constructor(
    private readonly game: GameService,
    private readonly matches: MatchesService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async listMine(
    @CurrentUser() user: JwtPayloadUser,
    @Query('limit') limit?: string,
  ) {
    const n = Math.min(100, Math.max(1, parseInt(limit ?? '50', 10) || 50));
    return this.matches.findForPlayer(user.sub, n);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getOne(@Param('id') id: string, @CurrentUser() user: JwtPayloadUser) {
    return this.game.getStateForPlayer(id, user.sub);
  }
}
