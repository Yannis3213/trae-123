import * as batchRepo from '../repositories/batch.js'

export function getBatches() {
  return batchRepo.findAllBatches()
}

export function getBatchDetail(id: string) {
  const batch = batchRepo.findBatchById(id)
  if (!batch) throw new Error('批次不存在')

  const rows = batchRepo.findImportRows(id)
  return { batch, rows }
}

export function getBatchDiffs(id: string) {
  const batch = batchRepo.findBatchById(id)
  if (!batch) throw new Error('批次不存在')

  return batchRepo.findDiffRows(id)
}

export function getDuplicates() {
  return batchRepo.findDuplicates()
}
