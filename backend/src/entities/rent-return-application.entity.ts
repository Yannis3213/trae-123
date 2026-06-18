import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';

export type ApplicationStatus = 'pending_dispatch' | 'processing' | 'closed';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type ExceptionType = 'normal' | 'missing_evidence' | 'overdue' | 'returned_for_correction' | 'status_conflict';

@Entity('rent_return_applications')
export class RentReturnApplication {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  applicationNo: string;

  @Column()
  tenantName: string;

  @Column()
  tenantPhone: string;

  @Column()
  roomNo: string;

  @Column({ type: 'date' })
  scheduledReturnDate: string;

  @Column({ type: 'date', nullable: true })
  actualReturnDate: string;

  @Column({
    type: 'text',
  })
  status: ApplicationStatus;

  @Column({
    type: 'text',
  })
  priority: Priority;

  @Column({
    type: 'text',
  })
  exceptionType: ExceptionType;

  @Column({ type: 'text', nullable: true })
  exceptionReason: string;

  @Column({ type: 'date' })
  deadline: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  depositAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  deductionAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actualRefundAmount: number;

  @Column({ type: 'text', nullable: true })
  deductionItems: string;

  @Column({ type: 'text', nullable: true })
  roomInspectionNotes: string;

  @Column({ type: 'text', nullable: true })
  evidenceFiles: string;

  @Column({ type: 'text', nullable: true })
  correctionNotes: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'creatorId' })
  creator: User;

  @Column({ nullable: true })
  creatorId: number;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'handlerId' })
  handler: User;

  @Column({ nullable: true })
  handlerId: number;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewerId' })
  reviewer: User;

  @Column({ nullable: true })
  reviewerId: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
