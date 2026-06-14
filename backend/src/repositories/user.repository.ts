import { getDb } from '../db/connection.js';
import { User, UserRole } from '../types/index.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { CONFIG } from '../config/index.js';

export class UserRepository {
  private db = getDb();

  findAll(): User[] {
    return this.db.prepare('SELECT id, username, role, name, store, created_at FROM USER').all() as User[];
  }

  findById(id: string): User | undefined {
    return this.db.prepare('SELECT * FROM USER WHERE id = ?').get(id) as User | undefined;
  }

  findByUsername(username: string): User | undefined {
    return this.db.prepare('SELECT * FROM USER WHERE username = ?').get(username) as User | undefined;
  }

  findByRole(role: UserRole): User[] {
    return this.db.prepare(`
      SELECT id, username, role, name, store, created_at FROM USER WHERE role = ?
    `).all(role) as User[];
  }

  create(user: Omit<User, 'id' | 'created_at'>): User {
    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync(user.password, CONFIG.PASSWORD_SALT);
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO USER (id, username, password, role, name, store, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, user.username, hashedPassword, user.role, user.name, user.store, now);

    return this.findById(id)!;
  }

  verifyPassword(username: string, password: string): User | null {
    const user = this.findByUsername(username);
    if (!user) return null;

    const isValid = bcrypt.compareSync(password, user.password);
    return isValid ? user : null;
  }
}
