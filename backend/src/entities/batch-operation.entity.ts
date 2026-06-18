import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { BatchOperationItem } from './batch-operation-item.entity';
import { User } from './user.entity';

export type BatchOperationType = 'batch_close';

export type BatchRuleVersion = 'v1';

@Entity('batch_operations')
export class BatchOperation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 32 })
  batchNo: string;

  @Column({ type: 'varchar', length: 20 })
  operationType: BatchOperationType;

  @Column()
  operatorId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ type: 'int', default: 0 })
  totalCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  failedCount: number;

  @Column({ type: 'int', default: 0 })
  skippedCount: number;

  @Column({ type: 'varchar', length: 10, default: 'v1' })
  ruleVersion: BatchRuleVersion;

  @Column({ type: 'varchar', length: 20, nullable: true })
  ruleSnapshotDate: string;

  @Column({ type: 'text', nullable: true })
  summary: string;

  @OneToMany(() => BatchOperationItem, item => item.batchOperation)
  items: BatchOperationItem[];

  @CreateDateColumn()
  createdAt: string;

  @UpdateDateColumn()
  updatedAt: string;
}
