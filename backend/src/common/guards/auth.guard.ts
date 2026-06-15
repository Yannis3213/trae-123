import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('未登录');
    }

    const token = authHeader.split(' ')[1];

    try {
      const decoded = this.decodeToken(token);
      request.user = decoded;
      return true;
    } catch (e) {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }
  }

  private decodeToken(token: string): any {
    const payload = token.split('.')[1];
    if (!payload) {
      throw new Error('Invalid token');
    }
    const decoded = Buffer.from(payload, 'base64').toString('utf-8');
    return JSON.parse(decoded);
  }
}
