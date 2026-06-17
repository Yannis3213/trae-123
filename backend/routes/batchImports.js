const Router = require('koa-router')
const multer = require('@koa/multer')
const { authMiddleware } = require('../middleware/auth')
const {
  processBatchImport,
  getBatchImportList,
  getBatchImportDetail,
  getImportRecordDiff
} = require('../services/batchImportService')

const router = new Router({ prefix: '/api/batch-imports' })
const upload = multer({ storage: multer.memoryStorage() })

router.use(authMiddleware)

router.get('/', async (ctx) => {
  const { page = 1, pageSize = 20 } = ctx.query
  const result = getBatchImportList({
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  })
  ctx.body = { success: true, data: result }
})

router.get('/:batchNo', async (ctx) => {
  const { batchNo } = ctx.params
  const detail = getBatchImportDetail(batchNo)
  if (!detail) {
    ctx.status = 404
    ctx.body = { success: false, error: '批次不存在' }
    return
  }
  ctx.body = { success: true, data: detail }
})

router.get('/:batchNo/records/:rowIndex/diff', async (ctx) => {
  const { batchNo, rowIndex } = ctx.params
  const diff = getImportRecordDiff(batchNo, parseInt(rowIndex))
  if (!diff) {
    ctx.status = 404
    ctx.body = { success: false, error: '记录不存在' }
    return
  }
  ctx.body = { success: true, data: diff }
})

router.post('/', upload.single('file'), async (ctx) => {
  try {
    const operator = ctx.state.user
    if (!ctx.file) {
      ctx.status = 400
      ctx.body = { success: false, error: '请上传Excel文件' }
      return
    }

    const fileBuffer = ctx.file.buffer
    const fileName = ctx.file.originalname
    const result = processBatchImport(fileBuffer, fileName, operator)
    ctx.body = { success: true, data: result }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

module.exports = router
