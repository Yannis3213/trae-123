import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { BatchOperation } from './batch-operation.entity';
import { RentReturnApplication } from './rent-return-application.entity';

export type BatchItemResult = 'success' | 'failed' | 'skipped';

@Entity('batch_operation_items')
export class BatchOperationItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  batchId: number;

  @ManyToOne(() => BatchOperation, batch => batch.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batchId' })
  batchOperation: BatchOperation;

  @Column({ type: 'varchar', length: 32 })
  batchNo: string;

  @Column()
  applicationId: number;

  @ManyToOne(() => RentReturnApplication)
  @JoinColumn({ name: 'applicationId' })
  application: RentReturnApplication;

  @Column({ type: 'varchar', length: 32, nullable: true })
  applicationNo: string;

  @Column({ type: 'varchar', length: 20 })
  result: BatchItemResult;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  deadline: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  exceptionType: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  statusBefore: string;

  @CreateDateColumn()
  createdAt: string;
}
