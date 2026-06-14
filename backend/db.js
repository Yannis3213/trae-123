import Database from 'better-sqlite3'
import { CONFIG } from './config.js'
import fs from 'fs'
import path from 'path'

const dbDir = path.dirname(CONFIG.DB_PATH)
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true })
}

if (!fs.existsSync(CONFIG.UPLOAD_DIR)) {
  fs.mkdirSync(CONFIG.UPLOAD_DIR, { recursive: true })
}

export const db = new Database(CONFIG.DB_PATH)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')
