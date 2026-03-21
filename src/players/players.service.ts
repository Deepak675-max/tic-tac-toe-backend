import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from './entities/player.entity';

@Injectable()
export class PlayersService {
  constructor(
    @InjectRepository(Player)
    private readonly players: Repository<Player>,
  ) {}

  async register(username: string): Promise<Player> {
    const normalized = username.trim();
    if (!normalized.length) {
      throw new ConflictException('Username required');
    }
    const existing = await this.players.findOne({
      where: { username: normalized },
    });
    if (existing) {
      throw new ConflictException('Username taken');
    }
    const player = this.players.create({ username: normalized });
    return this.players.save(player);
  }

  async findById(id: string): Promise<Player> {
    const p = await this.players.findOne({ where: { id } });
    if (!p) {
      throw new NotFoundException('Player not found');
    }
    return p;
  }

  async findByUsername(username: string): Promise<Player | null> {
    return this.players.findOne({
      where: { username: username.trim() },
    });
  }

  async leaderboard(limit: number) {
    return this.players.find({
      order: { wins: 'DESC', winStreak: 'DESC' },
      take: limit,
      select: ['id', 'username', 'wins', 'losses', 'winStreak'],
    });
  }

  async recordWin(playerId: string): Promise<void> {
    await this.players
      .createQueryBuilder()
      .update(Player)
      .set({
        wins: () => 'wins + 1',
        winStreak: () => '"winStreak" + 1',
      })
      .where('id = :id', { id: playerId })
      .execute();
  }

  async recordLoss(playerId: string): Promise<void> {
    await this.players
      .createQueryBuilder()
      .update(Player)
      .set({
        losses: () => 'losses + 1',
        winStreak: 0,
      })
      .where('id = :id', { id: playerId })
      .execute();
  }
}
