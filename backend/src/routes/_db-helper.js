import { ensureDb, saveDb } from '../db.js';

export function dbPrepare(db, sql) {
  return {
    stmt: db.prepare(sql),
    run(...params) {
      try {
        this.stmt.bind(params);
        while (this.stmt.step()) {}
        this.stmt.reset();
        const rid = db.exec('SELECT last_insert_rowid() AS id, changes() AS ch')[0]?.values?.[0] || [0, 0];
        return { lastInsertRowid: rid[0], changes: rid[1] };
      } catch (e) {
        this.stmt.reset();
        throw e;
      }
    },
    get(...params) {
      try {
        this.stmt.bind(params);
        if (this.stmt.step()) {
          const r = this.stmt.getAsObject();
          this.stmt.reset();
          return r;
        }
        this.stmt.reset();
        return undefined;
      } catch (e) {
        this.stmt.reset();
        throw e;
      }
    },
    all(...params) {
      try {
        this.stmt.bind(params);
        const rows = [];
        while (this.stmt.step()) {
          rows.push(this.stmt.getAsObject());
        }
        this.stmt.reset();
        return rows;
      } catch (e) {
        this.stmt.reset();
        throw e;
      }
    },
    free() {
      try { this.stmt.free(); } catch {}
    }
  };
}

export function lastInsertId(db) {
  return db.exec('SELECT last_insert_rowid() AS id')[0]?.values?.[0]?.[0] || 0;
}

export { ensureDb, saveDb };

export { authRoutes } from './auth.js';
export { orderRoutes } from './orders.js';
export { batchRoutes } from './batch.js';
export { auditRoutes } from './audit.js';
