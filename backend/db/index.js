const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')
const config = require('../config')

let dbInstance = null

function getDb() {
  if (!dbInstance) {
    const dbDir = path.dirname(config.dbPath)
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true })
    }
    dbInstance = new Database(config.dbPath)
    dbInstance.pragma('journal_mode = WAL')
    dbInstance.pragma('foreign_keys = ON')
  }
  return dbInstance
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close()
    dbInstance = null
  }
}

module.exports = { getDb, closeDb }
