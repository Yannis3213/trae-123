import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { ApplicationStatus } from '../../common/enums/application.enum';
import { ApplicationAttachment } from './attachment.entity';
import { ApplicationLog } from './log.entity';

@Entity('slaughter_applications')
export class SlaughterApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ unique: true, length: 50 })
  applicationNo: string;

  @Column({ length: 100 })
  farmName: string;

  @Column({ length: 50 })
  livestockType: string;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  totalWeight: number;

  @Column({ length: 100, nullable: true })
  barnNo: string;

  @Column({ length: 100, nullable: true })
  batchNo: string;

  @Column({ type: 'date', nullable: true })
  plannedDate: string;

  @Column({ length: 200, nullable: true })
  remark: string;

  @Index()
  @Column({ type: 'varchar', length: 40, default: ApplicationStatus.PENDING_CORRECTION })
  status: ApplicationStatus;

  @Column({ nullable: true, length: 100 })
  currentHandler: string;

  @Column({ nullable: true, length: 200 })
  rejectReason: string;

  @Column({ nullable: true, length: 200 })
  exceptionReason: string;

  @Column({ type: 'boolean', default: false })
  hasException: boolean;

  @Column({ type: 'boolean', default: false })
  isOverdue: boolean;

  @Column({ type: 'datetime', nullable: true })
  deadline: Date;

  @Column({ type: 'int', default: 0 })
  correctionCount: number;

  @Column({ nullable: true, length: 36 })
  importBatchId: string;

  @Column({ type: 'int', default: 1 })
  @VersionColumn()
  version: number;

  @Column({ nullable: true, length: 36 })
  createdBy: string;

  @Column({ nullable: true, length: 36 })
  updatedBy: string;

  @OneToMany(() => ApplicationAttachment, (att) => att.application, { cascade: true })
  attachments: ApplicationAttachment[];

  @OneToMany(() => ApplicationLog, (log) => log.application, { cascade: true })
  logs: ApplicationLog[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
