import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { ImportBatchSource } from '../common/enums/import-batch-source.enum';
import { ImportBatchStatus } from '../common/enums/import-batch-status.enum';
import { ImportBatchItem } from './import-batch-item.entity';

@Entity('import_batches')
export class ImportBatch {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  batchNo: string;

  @Column({
    type: 'text',
    default: ImportBatchSource.OFFLINE_LEDGER,
  })
  source: ImportBatchSource;

  @Column({ nullable: true })
  fileName: string;

  @Column({ default: 0 })
  totalCount: number;

  @Column({ default: 0 })
  successCount: number;

  @Column({ default: 0 })
  failCount: number;

  @Column()
  importedBy: number;

  @CreateDateColumn()
  importedAt: Date;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @Column({
    type: 'text',
    default: ImportBatchStatus.PROCESSING,
  })
  status: ImportBatchStatus;

  @OneToMany(() => ImportBatchItem, (i) => i.batch, { cascade: true })
  items: ImportBatchItem[];
}
