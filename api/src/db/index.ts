import initSqlJs, { Database as SqlJsDatabase } from 'sql.js'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '../../..')
const dataDir = resolve(projectRoot, 'data')
const uploadsDir = resolve(projectRoot, 'uploads')

mkdirSync(dataDir, { recursive: true })
mkdirSync(uploadsDir, { recursive: true })

const dbPath = resolve(dataDir, 'complaints.db')

class PreparedStatement {
  private stmt: any
  private sql: string
  private dbRef: SqlJsDatabase

  constructor(stmt: any, sql: string, dbRef: SqlJsDatabase) {
    this.stmt = stmt
    this.sql = sql
    this.dbRef = dbRef
  }

  all(...params: any[]): any[] {
    if (params.length > 0) this.stmt.bind(params)
    const results: any[] = []
    while (this.stmt.step()) {
      results.push(this.stmt.getAsObject())
    }
    this.stmt.reset()
    return results
  }

  get(...params: any[]): any | undefined {
    if (params.length > 0) this.stmt.bind(params)
    let result: any = undefined
    if (this.stmt.step()) {
      result = this.stmt.getAsObject()
    }
    this.stmt.reset()
    return result
  }

  run(...params: any[]): { changes: number; lastInsertRowid: number } {
    if (params.length > 0) this.stmt.bind(params)
    this.stmt.step()
    const changes = this.dbRef.getRowsModified()
    this.stmt.reset()
    return { changes, lastInsertRowid: 0 }
  }
}

class DatabaseWrapper {
  private db: SqlJsDatabase
  private saveTimer: ReturnType<typeof setTimeout> | null = null

  constructor(db: SqlJsDatabase) {
    this.db = db
    this.db.run('PRAGMA foreign_keys = ON')
  }

  prepare(sql: string): PreparedStatement {
    const stmt = this.db.prepare(sql)
    return new PreparedStatement(stmt, sql, this.db)
  }

  exec(sql: string): void {
    this.db.run(sql)
  }

  pragma(pragma: string): void {
    this.db.run(`PRAGMA ${pragma}`)
  }

  transaction<T>(fn: () => T): T {
    this.db.run('BEGIN TRANSACTION')
    try {
      const result = fn()
      this.db.run('COMMIT')
      this.scheduleSave()
      return result
    } catch (err) {
      this.db.run('ROLLBACK')
      throw err
    }
  }

  save(): void {
    try {
      const data = this.db.export()
      writeFileSync(dbPath, Buffer.from(data))
    } catch {}
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => this.save(), 100)
  }

  notifyChange(): void {
    this.scheduleSave()
  }
}

export let db: DatabaseWrapper

export async function initDatabase(): Promise<void> {
  const SQL = await initSqlJs()

  let sqlJsDb: SqlJsDatabase
  if (existsSync(dbPath)) {
    const buffer = readFileSync(dbPath)
    sqlJsDb = new SQL.Database(buffer)
  } else {
    sqlJsDb = new SQL.Database()
  }

  db = new DatabaseWrapper(sqlJsDb)

  const origPrepare = db.prepare.bind(db)
  const origExec = db.exec.bind(db)

  db.prepare = function(sql: string) {
    const stmt = origPrepare(sql)
    const origRun = stmt.run.bind(stmt)

    stmt.run = function(...params: any[]) {
      const result = origRun(...params)
      if (!sql.trim().toUpperCase().startsWith('SELECT')) {
        db.notifyChange()
      }
      return result
    }

    return stmt
  }

  db.exec = function(sql: string) {
    origExec(sql)
    db.notifyChange()
  }
}
