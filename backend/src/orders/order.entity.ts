import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, OneToMany, VersionColumn } from 'typeorm';
import { User, UserRole } from '../auth/user.entity';
import { EvidenceFile } from './evidence.entity';

export type OrderStatus = 'PENDING_AUDIT' | 'AUDIT_PASSED' | 'SYNCED';
export type WarningLevel = 'NORMAL' | 'WARNING' | 'DANGER';
export type OrderStage = 'REGISTER' | 'VERIFY' | 'ARCHIVE';

export const STATUS_CN: Record<OrderStatus, string> = {
  PENDING_AUDIT: '待审核',
  AUDIT_PASSED: '审核通过',
  SYNCED: '已同步',
};

export const STAGE_CN: Record<OrderStage, string> = {
  REGISTER: '登记',
  VERIFY: '过程核验',
  ARCHIVE: '复核归档',
};

export const WARNING_CN: Record<WarningLevel, string> = {
  NORMAL: '正常',
  WARNING: '预警',
  DANGER: '紧急',
};

export const STAGE_TRANSITION: Record<OrderStage, { next?: OrderStage; targetStatus: OrderStatus; requireEvidence?: boolean; nextDefaultRole?: UserRole }> = {
  REGISTER: { next: 'VERIFY', targetStatus: 'PENDING_AUDIT', requireEvidence: true, nextDefaultRole: 'QC_SUPERVISOR' },
  VERIFY: { next: 'ARCHIVE', targetStatus: 'AUDIT_PASSED', requireEvidence: true, nextDefaultRole: 'CS_MANAGER' },
  ARCHIVE: { targetStatus: 'SYNCED', requireEvidence: true },
};

export const ROLE_ALLOWED_STAGE: Record<UserRole, OrderStage[]> = {
  CS_AGENT: ['REGISTER'],
  QC_SUPERVISOR: ['VERIFY'],
  CS_MANAGER: ['ARCHIVE'],
  ADMIN: ['REGISTER', 'VERIFY', 'ARCHIVE'],
};

@Entity('knowledge_orders')
export class KnowledgeOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 64 })
  orderNo: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'varchar', length: 32, default: 'PENDING_AUDIT' })
  status: OrderStatus;

  @Column({ type: 'varchar', length: 32, default: 'REGISTER' })
  stage: OrderStage;

  @Column({ length: 128, nullable: true })
  knowledgeCategory: string | null;

  @Column({ default: false })
  hasEvidence: boolean;

  @Column({ type: 'text', nullable: true })
  anomalyNote: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  lastFailureReason: string | null;

  @Column({ type: 'text', nullable: true })
  lastFailureMessage: string | null;

  @Column({ type: 'varchar', length: 32, default: 'NORMAL' })
  warningLevel: WarningLevel;

  @Column({ type: 'date', nullable: true })
  deadline: string | null;

  @Column({ nullable: true })
  registeredById: string | null;
  @ManyToOne(() => User, { nullable: true, eager: false })
  @JoinColumn({ name: 'registeredById' })
  registeredBy?: User;

  @Column({ nullable: true })
  verifiedById: string | null;
  @ManyToOne(() => User, { nullable: true, eager: false })
  @JoinColumn({ name: 'verifiedById' })
  verifiedBy?: User;

  @Column({ nullable: true })
  archivedById: string | null;
  @ManyToOne(() => User, { nullable: true, eager: false })
  @JoinColumn({ name: 'archivedById' })
  archivedBy?: User;

  @Column({ nullable: true })
  nextHandlerId: string | null;
  @ManyToOne(() => User, { nullable: true, eager: false })
  @JoinColumn({ name: 'nextHandlerId' })
  nextHandler?: User;

  @Column({ nullable: true })
  ownerId: string | null;
  @ManyToOne(() => User, { nullable: true, eager: false })
  @JoinColumn({ name: 'ownerId' })
  owner?: User;

  @OneToMany(() => EvidenceFile, (e) => e.order, { cascade: true })
  evidences?: EvidenceFile[];

  @Column({ type: 'datetime', nullable: true })
  registeredAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  archivedAt: Date | null;

  @VersionColumn({ default: 1 })
  version: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
