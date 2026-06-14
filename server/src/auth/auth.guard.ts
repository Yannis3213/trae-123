import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { getDatabase } from '../database/database.module';

@Injectable()
export class AuthGuard implements CanActivate {
  private db: Database.Database;

  constructor() {
    this.db = getDatabase();
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];
    if (!authHeader) {
      throw new UnauthorizedException('缺少认证信息');
    }

    let userId: string;
    try {
      userId = Buffer.from(authHeader, 'base64').toString('utf-8');
    } catch {
      throw new UnauthorizedException('无效的认证令牌');
    }

    const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    request.user = user;
    return true;
  }
}
