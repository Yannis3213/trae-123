import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { ImportBatch } from './import-batch.entity';

@Entity('import_batch_items')
export class ImportBatchItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  batchId: number;

  @Column()
  rowIndex: number;

  @Column({ type: 'text' })
  originalData: string;

  @Column({ nullable: true })
  certReceiptId: number;

  @Column({ default: false })
  success: boolean;

  @Column({ default: false })
  skipped: boolean;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'text', nullable: true })
  skipReason: string;

  @Column({ type: 'datetime', nullable: true })
  processedAt: Date;

  @ManyToOne(() => ImportBatch, (b) => b.items)
  @JoinColumn({ name: 'batchId' })
  batch: ImportBatch;

  getOriginalDataObj(): any {
    if (!this.originalData) return null;
    try {
      return JSON.parse(this.originalData);
    } catch {
      return null;
    }
  }

  setOriginalDataObj(data: any): void {
    this.originalData = JSON.stringify(data || {});
  }
}
