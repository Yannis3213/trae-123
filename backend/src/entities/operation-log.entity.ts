import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';
import { RentReturnApplication } from './rent-return-application.entity';
import { BatchOperation } from './batch-operation.entity';

@Entity('operation_logs')
export class OperationLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  action: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  oldValue: string;

  @Column({ type: 'text', nullable: true })
  newValue: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column()
  operatorId: number;

  @ManyToOne(() => RentReturnApplication, { nullable: true })
  @JoinColumn({ name: 'applicationId' })
  application: RentReturnApplication;

  @Column({ nullable: true })
  applicationId: number;

  @Column({ type: 'varchar', length: 32, nullable: true })
  batchNo: string;

  @ManyToOne(() => BatchOperation, { nullable: true })
  @JoinColumn({ name: 'batchNo', referencedColumnName: 'batchNo' })
  batchOperation: BatchOperation;

  @CreateDateColumn()
  createdAt: Date;
}
