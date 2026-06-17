import { Hono } from 'hono'
import { authMiddleware } from '../middleware/auth.js'
import * as ledgerService from '../services/ledger.js'

const ledger = new Hono()

ledger.get('/batches', authMiddleware, (c) => {
  const batches = ledgerService.getBatches()
  return c.json(batches)
})

ledger.get('/batches/:id', authMiddleware, (c) => {
  const id = c.req.param('id')

  try {
    const detail = ledgerService.getBatchDetail(id)
    return c.json(detail)
  } catch (err: any) {
    return c.json({ error: err.message }, 404)
  }
})

ledger.get('/batches/:id/diff', authMiddleware, (c) => {
  const id = c.req.param('id')

  try {
    const diffs = ledgerService.getBatchDiffs(id)
    return c.json(diffs)
  } catch (err: any) {
    return c.json({ error: err.message }, 404)
  }
})

ledger.get('/duplicates', authMiddleware, (c) => {
  const duplicates = ledgerService.getDuplicates()
  return c.json(duplicates)
})

export default ledger
