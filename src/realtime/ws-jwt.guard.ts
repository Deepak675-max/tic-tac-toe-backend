import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

type SocketWithUser = Socket & {
  data: { user?: { sub: string; username: string } };
};

@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const client = context.switchToWs().getClient<SocketWithUser>();
    const token = this.extractToken(client);
    if (!token) {
      throw new WsException('Unauthorized');
    }
    try {
      const payload = this.jwt.verify(token);
      client.data.user = payload;
      return true;
    } catch {
      throw new WsException('Unauthorized');
    }
  }

  private extractToken(client: SocketWithUser): string | undefined {
    const authHeader = client.handshake.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7);
    }
    const t = client.handshake.auth?.token;
    if (typeof t === 'string') {
      return t;
    }
    return undefined;
  }
}
