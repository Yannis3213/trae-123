import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { User } from './user.entity';
import { Attachment } from './attachment.entity';
import { ProcessingRecord } from './processing-record.entity';
import { AuditLog } from './audit-log.entity';
import { ExceptionReason } from './exception-reason.entity';

export enum InvitationStage {
  MEDIA_INVITATION = 'media_invitation',
  GUEST_CONFIRMATION = 'guest_confirmation',
  INVITATION_REGISTRATION = 'invitation_registration',
}

export enum InvitationStatus {
  DRAFT = 'draft',
  PENDING_SUBMIT = 'pending_submit',
  PENDING_REVIEW = 'pending_review',
  RETURNED_FOR_CORRECTION = 'returned_for_correction',
  IN_PROGRESS = 'in_progress',
  MATERIALS_MISSING = 'materials_missing',
  TIMEOUT = 'timeout',
  STATUS_CONFLICT = 'status_conflict',
  PENDING_FINAL_REVIEW = 'pending_final_review',
  ARCHIVED = 'archived',
  REJECTED = 'rejected',
}

@Entity('media_invitations')
export class MediaInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  invitationNo: string;

  @Column()
  mediaName: string;

  @Column({ nullable: true })
  mediaCategory: string;

  @Column({ nullable: true })
  reporterName: string;

  @Column({ nullable: true })
  reporterPhone: string;

  @Column({ nullable: true })
  reporterEmail: string;

  @Column({ type: 'date', nullable: true })
  interviewDate: string;

  @Column({ nullable: true })
  interviewLocation: string;

  @Column({ type: 'text', nullable: true })
  interviewTopic: string;

  @Column({
    type: 'simple-enum',
    enum: InvitationStage,
    default: InvitationStage.MEDIA_INVITATION,
  })
  currentStage: InvitationStage;

  @Column({
    type: 'simple-enum',
    enum: InvitationStatus,
    default: InvitationStatus.DRAFT,
  })
  currentStatus: InvitationStatus;

  @Column({ nullable: true })
  guestName: string;

  @Column({ nullable: true })
  guestTitle: string;

  @Column({ type: 'date', nullable: true })
  guestConfirmDate: string;

  @Column({ default: false })
  guestConfirmed: boolean;

  @Column({ type: 'text', nullable: true })
  registrationRemark: string;

  @Column({ type: 'date', nullable: true })
  registrationDate: string;

  @Column({ nullable: true })
  batchNo: string;

  @Column({ nullable: true })
  source: string;

  @Column({ type: 'text', nullable: true })
  originalData: string;

  @Column({ type: 'text', nullable: true })
  differenceNote: string;

  @Column({ default: false })
  isDuplicate: boolean;

  @Column({ nullable: true })
  duplicateOfId: string;

  @Column({ type: 'text', nullable: true })
  exceptionNote: string;

  @Column({ type: 'text', nullable: true })
  evidenceNote: string;

  @Column({ nullable: true })
  deadline: string;

  @ManyToOne(() => User, (user) => user.createdInvitations, { nullable: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ nullable: true })
  createdById: string;

  @Column({ type: 'text', nullable: true })
  registrarNote: string;

  @Column({ type: 'text', nullable: true })
  supervisorNote: string;

  @Column({ type: 'text', nullable: true })
  reviewerNote: string;

  @Column({ nullable: true })
  registrarId: string;

  @Column({ nullable: true })
  supervisorId: string;

  @Column({ nullable: true })
  reviewerId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Attachment, (att) => att.invitation)
  attachments: Attachment[];

  @OneToMany(() => ProcessingRecord, (pr) => pr.invitation)
  processingRecords: ProcessingRecord[];

  @OneToMany(() => AuditLog, (log) => log.invitation)
  auditLogs: AuditLog[];

  @OneToMany(() => ExceptionReason, (er) => er.invitation)
  exceptionReasons: ExceptionReason[];
}
