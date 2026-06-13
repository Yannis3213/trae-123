import { Injectable, Inject } from '@nestjs/common';

@Injectable()
export class UsersService {
  constructor(@Inject('DATABASE_CONNECTION') private db: any) {}

  findAll() {
    return this.db.prepare('SELECT * FROM users').all();
  }

  findById(id: string) {
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }

  findByRole(role: string) {
    return this.db.prepare('SELECT * FROM users WHERE role = ?').all(role);
  }
}
