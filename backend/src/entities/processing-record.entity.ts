import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { MediaInvitation, InvitationStage, InvitationStatus } from './media-invitation.entity';
import { User } from './user.entity';

export enum ProcessingAction {
  CREATE = 'create',
  SUBMIT = 'submit',
  REVIEW = 'review',
  RETURN = 'return',
  PROCESS = 'process',
  SUPPLEMENT = 'supplement',
  MARK_TIMEOUT = 'mark_timeout',
  MARK_CONFLICT = 'mark_conflict',
  SUBMIT_FINAL = 'submit_final',
  ARCHIVE = 'archive',
  REJECT = 'reject',
  UPDATE_EVIDENCE = 'update_evidence',
  UPDATE_EXCEPTION = 'update_exception',
}

@Entity('processing_records')
export class ProcessingRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'simple-enum',
    enum: ProcessingAction,
  })
  action: ProcessingAction;

  @Column({
    type: 'simple-enum',
    enum: InvitationStage,
    nullable: true,
  })
  fromStage: InvitationStage;

  @Column({
    type: 'simple-enum',
    enum: InvitationStage,
    nullable: true,
  })
  toStage: InvitationStage;

  @Column({
    type: 'simple-enum',
    enum: InvitationStatus,
    nullable: true,
  })
  fromStatus: InvitationStatus;

  @Column({
    type: 'simple-enum',
    enum: InvitationStatus,
    nullable: true,
  })
  toStatus: InvitationStatus;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @ManyToOne(() => MediaInvitation, (inv) => inv.processingRecords, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'invitationId' })
  invitation: MediaInvitation;

  @Column()
  invitationId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ nullable: true })
  operatorId: string;

  @CreateDateColumn()
  createdAt: Date;
}
