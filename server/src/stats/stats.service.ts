import { Injectable } from '@nestjs/common';
import Database from 'better-sqlite3';
import { getDatabase } from '../database/database.module';

@Injectable()
export class StatsService {
  private db: Database.Database;

  constructor() {
    this.db = getDatabase();
  }

  getStats() {
    const byStatus: Record<string, number> = {};
    const statuses = ['pending', 'transferred', 'processing', 'reviewed', 'archived', 'returned'];
    for (const s of statuses) {
      const row = this.db.prepare('SELECT COUNT(*) as cnt FROM declarations WHERE status = ?').get(s) as any;
      byStatus[s] = row.cnt;
    }

    const overdueRow = this.db.prepare("SELECT COUNT(*) as cnt FROM declarations WHERE overdue_level = 'overdue'").get() as any;

    const byRole: Record<string, number> = {};
    const roles = ['customer_manager', 'transaction_specialist', 'risk_manager'];
    for (const r of roles) {
      const row = this.db.prepare('SELECT COUNT(*) as cnt FROM users WHERE role = ?').get(r) as any;
      byRole[r] = row.cnt;
    }

    return {
      byStatus,
      overdueCount: overdueRow.cnt,
      byRole,
    };
  }
}
