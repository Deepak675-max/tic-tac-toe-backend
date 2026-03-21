import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PlayersService } from '../players/players.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly players: PlayersService,
    private readonly jwt: JwtService,
  ) {}

  async register(username: string) {
    const player = await this.players.register(username);
    const token = await this.signPlayer(player.id, player.username);
    return { accessToken: token, player };
  }

  async login(username: string) {
    const player = await this.players.findByUsername(username);
    if (!player) {
      throw new UnauthorizedException('Unknown username');
    }
    const token = await this.signPlayer(player.id, player.username);
    return { accessToken: token, player };
  }

  private signPlayer(id: string, username: string) {
    return this.jwt.signAsync({ sub: id, username });
  }
}
