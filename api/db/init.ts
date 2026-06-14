import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = path.resolve(process.cwd(), 'data', 'loss_records.db');
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const migrationSQL = fs.readFileSync(
  path.resolve(process.cwd(), 'migrations', '001_init.sql'),
  'utf-8'
);

db.exec(migrationSQL);

console.log('Database initialized successfully at:', dbPath);

db.close();
