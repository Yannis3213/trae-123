import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serve } from '@hono/node-server'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { existsSync, readFileSync } from 'fs'
import { initDatabase } from './db/index.js'
import { initSchema } from './db/schema.js'
import auth from './controllers/auth.js'
import { complaints, attachments } from './controllers/complaint.js'
import importCtrl from './controllers/import.js'
import ledger from './controllers/ledger.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '../..')

async function main() {
  await initDatabase()
  initSchema()

  const app = new Hono()

  app.use('*', cors({
    origin: 'http://localhost:3007',
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }))

  app.route('/api/auth', auth)
  app.route('/api/complaints', complaints)
  app.route('/api/attachments', attachments)
  app.route('/api/import', importCtrl)
  app.route('/api/ledger', ledger)

  app.get('/uploads/*', (c) => {
    const reqPath = c.req.path.replace('/uploads/', '')
    const filePath = resolve(projectRoot, 'uploads', reqPath)

    if (!existsSync(filePath)) {
      return c.json({ error: '文件不存在' }, 404)
    }

    const buffer = readFileSync(filePath)
    const ext = reqPath.split('.').pop()?.toLowerCase()
    const contentTypes: Record<string, string> = {
      pdf: 'application/pdf',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }

    c.header('Content-Type', contentTypes[ext || ''] || 'application/octet-stream')
    return c.body(buffer)
  })

  const port = 8007

  serve({
    fetch: app.fetch,
    port,
  }, () => {
    console.log(`Server is running on http://localhost:${port}`)
  })
}

main()
