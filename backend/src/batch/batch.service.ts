import { Injectable, Inject, NotFoundException } from '@nestjs/common';

@Injectable()
export class BatchService {
  constructor(@Inject('DATABASE_CONNECTION') private db: any) {}

  findById(batchId: string) {
    const batch = this.db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);
    if (!batch) {
      throw new NotFoundException('批次不存在');
    }
    const results = this.db.prepare('SELECT * FROM import_results WHERE batchId = ? ORDER BY rowNo ASC').all(batchId);
    return { ...batch, results };
  }

  findAll() {
    return this.db.prepare('SELECT * FROM import_batches ORDER BY importedAt DESC').all();
  }
}
