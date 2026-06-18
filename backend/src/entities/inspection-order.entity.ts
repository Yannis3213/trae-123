import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, OneToMany } from 'typeorm';
import { User } from './user.entity';
import { Attachment } from './attachment.entity';
import { ProcessingRecord } from './processing-record.entity';
import { AuditNote } from './audit-note.entity';

export enum InspectionStatus {
  PENDING_REVIEW = '待审核',
  NEEDS_CORRECTION = '退回补正',
  REVIEW_PASSED = '审核通过',
  SYNCED = '已同步',
}

export enum WarningLevel {
  NORMAL = '正常',
  NEAR_DUE = '临期',
  OVERDUE = '逾期',
}

export enum SourceModule {
  TEMPERATURE_INSPECTION = '温度巡检',
  DEVIATION_HANDLING = '偏差处置',
  INSPECTION_REGISTRATION = '温控巡检单登记',
}

@Entity('inspection_orders')
export class InspectionOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  orderNo: string;

  @Column({
    type: 'simple-enum',
    enum: InspectionStatus,
    default: InspectionStatus.PENDING_REVIEW,
  })
  status: InspectionStatus;

  @Column({ type: 'date' })
  inspectionDate: string;

  @Column()
  warehouseName: string;

  @Column()
  temperatureZone: string;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  targetTemperature: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  actualTemperature: number;

  @Column({ nullable: true })
  abnormalReason: string;

  @Column({
    type: 'simple-enum',
    enum: WarningLevel,
    default: WarningLevel.NORMAL,
  })
  warningLevel: WarningLevel;

  @Column({ type: 'datetime', nullable: true })
  dueDate: Date;

  @Column({ nullable: true })
  responsiblePerson: string;

  @Column({ default: false })
  hasEvidence: boolean;

  @Column({ default: false })
  temperatureInspectionMatched: boolean;

  @Column({ default: false })
  deviationHandlingMatched: boolean;

  @Column({ default: false })
  registrationMatched: boolean;

  @Column({ default: false })
  hasStatusConflict: boolean;

  @Column({ type: 'text', nullable: true })
  correctionNote: string;

  @ManyToOne(() => User, (user) => user.createdOrders, { eager: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  createdById: string;

  @OneToMany(() => Attachment, (att) => att.inspectionOrder, { cascade: true })
  attachments: Attachment[];

  @OneToMany(() => ProcessingRecord, (rec) => rec.inspectionOrder, { cascade: true })
  processingRecords: ProcessingRecord[];

  @OneToMany(() => AuditNote, (note) => note.inspectionOrder, { cascade: true })
  auditNotes: AuditNote[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
