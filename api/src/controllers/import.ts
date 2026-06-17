import { Hono } from 'hono'
import { authMiddleware } from '../middleware/auth.js'
import * as importService from '../services/import.js'
import { mkdirSync, writeFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const imp = new Hono()

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '../../..')
const uploadsDir = resolve(projectRoot, 'uploads')

imp.post('/upload', authMiddleware, async (c) => {
  const user = c.get('user')

  const formData = await c.req.parseBody()
  const file = formData['file']

  if (!file || !(file instanceof File)) {
    return c.json({ error: '请上传文件' }, 400)
  }

  mkdirSync(uploadsDir, { recursive: true })

  const buffer = Buffer.from(await file.arrayBuffer())
  const filePath = resolve(uploadsDir, `import-${Date.now()}-${file.name}`)
  writeFileSync(filePath, buffer)

  try {
    const result = importService.uploadAndParse({
      path: filePath,
      originalname: file.name,
      size: file.size,
      mimetype: file.type,
    }, user.id)
    return c.json(result, 201)
  } catch (err: any) {
    return c.json({ error: err.message }, 400)
  }
})

imp.get('/:batchId/preview', authMiddleware, (c) => {
  const batchId = c.req.param('batchId')

  try {
    const result = importService.previewBatch(batchId)
    return c.json(result)
  } catch (err: any) {
    return c.json({ error: err.message }, 404)
  }
})

imp.post('/:batchId/confirm', authMiddleware, (c) => {
  const batchId = c.req.param('batchId')
  const user = c.get('user')

  try {
    const result = importService.confirmImport(batchId, user.id)
    return c.json(result)
  } catch (err: any) {
    return c.json({ error: err.message }, 400)
  }
})

export default imp
