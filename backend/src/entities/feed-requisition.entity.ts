import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum RequisitionStatus {
  PENDING_VERIFY = 'PENDING_VERIFY',
  VERIFY_FAILED = 'VERIFY_FAILED',
  VERIFY_COMPLETED = 'VERIFY_COMPLETED',
}

export enum WarningLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

@Entity('feed_requisitions')
export class FeedRequisition {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  requisitionNo: string;

  @Column()
  feedType: string;

  @Column('decimal', { precision: 10, scale: 2 })
  quantity: number;

  @Column()
  unit: string;

  @Column({
    type: 'simple-enum',
    enum: RequisitionStatus,
    default: RequisitionStatus.PENDING_VERIFY,
  })
  status: RequisitionStatus;

  @Column()
  responsiblePerson: string;

  @Column({ type: 'date' })
  deadline: string;

  @Column({
    type: 'simple-enum',
    enum: WarningLevel,
    default: WarningLevel.MEDIUM,
  })
  warningLevel: WarningLevel;

  @Column({ default: false })
  hasFeedStockIn: boolean;

  @Column({ default: false })
  hasBatchRequisition: boolean;

  @Column({ default: false })
  hasConsumptionCheck: boolean;

  @Column({ default: false })
  vetVerified: boolean;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
