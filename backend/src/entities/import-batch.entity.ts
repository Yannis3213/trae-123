import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum BatchStatus {
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Entity('import_batches')
export class ImportBatch {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  batchNo: string;

  @Column()
  source: string;

  @Column({ default: 0 })
  totalCount: number;

  @Column({ default: 0 })
  successCount: number;

  @Column({ default: 0 })
  failCount: number;

  @Column({
    type: 'simple-enum',
    enum: BatchStatus,
    default: BatchStatus.PROCESSING,
  })
  status: BatchStatus;

  @Column()
  importedBy: string;

  @CreateDateColumn()
  importedAt: Date;

  @Column({ type: 'text', nullable: true })
  remark: string;
}
