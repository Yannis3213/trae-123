import { Injectable, UnauthorizedException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { getDatabase } from '../database/database.module';

@Injectable()
export class AuthService {
  private db: Database.Database;

  constructor() {
    this.db = getDatabase();
  }

  login(username: string, password: string) {
    const user = this.db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password) as any;
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    const token = Buffer.from(user.id).toString('base64');
    return {
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role,
      },
      token,
    };
  }

  me(userId: string) {
    const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }
    return {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      role: user.role,
    };
  }
}
