import { Injectable, ConflictException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { type LedgerBatchRow, type LedgerMappingRow } from '../shared/types.js';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class LedgerService {
  constructor(private dbService: DatabaseService) {}

  findAllBatches(): LedgerBatchRow[] {
    return this.dbService.query<LedgerBatchRow>('SELECT * FROM ledger_batch ORDER BY imported_at DESC');
  }

  findBatchById(id: string): LedgerBatchRow | undefined {
    return this.dbService.get<LedgerBatchRow>('SELECT * FROM ledger_batch WHERE id = ?', [id]);
  }

  findMappingsByCheckId(checkId: string): LedgerMappingRow[] {
    return this.dbService.query<LedgerMappingRow>(
      'SELECT * FROM ledger_mapping WHERE check_id = ?',
      [checkId],
    );
  }

  findMappingsByBatchId(batchId: string): LedgerMappingRow[] {
    return this.dbService.query<LedgerMappingRow>(
      'SELECT * FROM ledger_mapping WHERE batch_id = ?',
      [batchId],
    );
  }

  importBatch(data: {
    batch_no: string;
    source: string;
    records: Array<{
      check_id: string;
      offline_data: string;
      difference_note?: string;
    }>;
  }): { batch: LedgerBatchRow; conflicts: string[]; differences: string[] } {
    const existing = this.dbService.get<LedgerBatchRow>(
      'SELECT id FROM ledger_batch WHERE batch_no = ?',
      [data.batch_no],
    );
    if (existing) {
      throw new ConflictException(`批次号 ${data.batch_no} 已存在，不允许重复导入`);
    }

    const conflicts: string[] = [];
    const differences: string[] = [];
    let conflictCount = 0;
    let differenceCount = 0;

    for (const record of data.records) {
      const check = this.dbService.get('SELECT id FROM "check" WHERE id = ?', [record.check_id]);
      if (!check) {
        conflicts.push(`核查单 ${record.check_id} 不存在`);
        conflictCount++;
        continue;
      }

      const existingMapping = this.dbService.get<LedgerMappingRow>(
        'SELECT id FROM ledger_mapping WHERE check_id = ?',
        [record.check_id],
      );
      if (existingMapping) {
        conflicts.push(`核查单 ${record.check_id} 已有台账映射，重复回填被拦截`);
        conflictCount++;
        continue;
      }

      if (record.difference_note) {
        differences.push(`核查单 ${record.check_id}: ${record.difference_note}`);
        differenceCount++;
      }
    }

    const now = new Date().toISOString();
    const batchId = uuidv4();
    this.dbService.run(
      'INSERT INTO ledger_batch (id, batch_no, source, imported_at, record_count, conflict_count, difference_count) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [batchId, data.batch_no, data.source, now, data.records.length, conflictCount, differenceCount],
    );

    for (const record of data.records) {
      const check = this.dbService.get('SELECT id FROM "check" WHERE id = ?', [record.check_id]);
      if (!check) continue;

      const existingMapping = this.dbService.get('SELECT id FROM ledger_mapping WHERE check_id = ?', [record.check_id]);
      if (existingMapping) continue;

      this.dbService.run(
        'INSERT INTO ledger_mapping (id, check_id, batch_id, offline_data, difference_note) VALUES (?, ?, ?, ?, ?)',
        [uuidv4(), record.check_id, batchId, record.offline_data, record.difference_note || null],
      );
    }

    const batch = this.findBatchById(batchId)!;
    return { batch, conflicts, differences };
  }

  backfill(batchNo: string, records: Array<{ check_id: string; offline_data: string }>): {
    total: number;
    success: number;
    failed: number;
    errors: Array<{ check_id: string; reason: string; category: string }>;
  } {
    const batch = this.dbService.get<LedgerBatchRow>(
      'SELECT id FROM ledger_batch WHERE batch_no = ?',
      [batchNo],
    );
    if (!batch) {
      throw new ConflictException(`批次号 ${batchNo} 不存在`);
    }

    const result = { total: records.length, success: 0, failed: 0, errors: [] as Array<{ check_id: string; reason: string; category: string }> };

    for (const record of records) {
      const check = this.dbService.get('SELECT id, status FROM "check" WHERE id = ?', [record.check_id]);
      if (!check) {
        result.failed++;
        result.errors.push({ check_id: record.check_id, reason: '核查单不存在', category: 'status_conflict' });
        continue;
      }

      const existingMapping = this.dbService.get<LedgerMappingRow>(
        'SELECT id FROM ledger_mapping WHERE check_id = ? AND batch_id = ?',
        [record.check_id, batch.id],
      );
      if (existingMapping) {
        result.failed++;
        result.errors.push({ check_id: record.check_id, reason: '该核查单在此批次中已有映射，重复回填被拦截', category: 'duplicate_backfill' });
        continue;
      }

      const allMappings = this.dbService.get<LedgerMappingRow>(
        'SELECT id FROM ledger_mapping WHERE check_id = ?',
        [record.check_id],
      );
      if (allMappings) {
        result.failed++;
        result.errors.push({ check_id: record.check_id, reason: '该核查单已有其他批次的台账映射，线上线下冲突', category: 'online_offline_conflict' });
        continue;
      }

      this.dbService.run(
        'INSERT INTO ledger_mapping (id, check_id, batch_id, offline_data, difference_note) VALUES (?, ?, ?, ?, ?)',
        [uuidv4(), record.check_id, batch.id, record.offline_data, null],
      );
      result.success++;
    }

    return result;
  }
}
