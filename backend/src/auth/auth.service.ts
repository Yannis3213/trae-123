import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { type AuthUser, type UserRow } from '../shared/types.js';

@Injectable()
export class AuthService {
  private tokenStore: Map<string, AuthUser> = new Map();

  constructor(private dbService: DatabaseService) {}

  login(username: string, password: string): AuthUser | null {
    const user = this.dbService.get<UserRow>(
      'SELECT * FROM user WHERE username = ? AND password = ?',
      [username, password],
    );
    if (!user) return null;

    const existingToken = [...this.tokenStore.entries()].find(
      ([, v]) => v.id === user.id,
    );
    if (existingToken) {
      this.tokenStore.delete(existingToken[0]);
    }

    const token = `token_${user.id}_${Date.now()}`;
    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      token,
    };
    this.tokenStore.set(token, authUser);
    return authUser;
  }

  validateToken(token: string): AuthUser | null {
    return this.tokenStore.get(token) || null;
  }

  logout(token: string): void {
    this.tokenStore.delete(token);
  }
}
