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
import { CourseBooking } from './course-booking.entity';
import { CourseVerification } from './course-verification.entity';
import { TrainingFeedback } from './training-feedback.entity';
import { AuditLog } from './audit-log.entity';
import { User } from './user.entity';

export type OrderStatus = 'pending_fix' | 'reviewing' | 'completed';
export type WarningLevel = 'normal' | 'warning' | 'overdue';

@Entity('course_orders')
export class CourseOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  orderNo: string;

  @Column()
  memberName: string;

  @Column()
  memberPhone: string;

  @Column()
  courseName: string;

  @Column('int')
  totalSessions: number;

  @Column('int')
  remainingSessions: number;

  @Column('decimal')
  amount: number;

  @Column({
    type: 'simple-enum',
    enum: ['pending_fix', 'reviewing', 'completed'],
    default: 'pending_fix',
  })
  status: OrderStatus;

  @Column({ type: 'datetime', nullable: true })
  deadline: Date;

  @Column({ default: '' })
  currentNode: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'consultantId' })
  consultant: User;

  @Column({ nullable: true })
  consultantId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'supervisorId' })
  supervisor: User;

  @Column({ nullable: true })
  supervisorId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'managerId' })
  manager: User;

  @Column({ nullable: true })
  managerId: string;

  @Column({ type: 'text', default: '' })
  auditRemark: string;

  @Column({ type: 'text', default: '' })
  fixRemark: string;

  @Column({ default: '' })
  responsiblePerson: string;

  @Column({ type: 'text', default: '' })
  nodeTimeoutReason: string;

  @Column({ default: false })
  statusConflict: boolean;

  @Column({ type: 'text', default: '' })
  statusConflictReason: string;

  @OneToMany(() => CourseBooking, (booking) => booking.order, {
    cascade: true,
  })
  bookings: CourseBooking[];

  @OneToMany(() => CourseVerification, (verification) => verification.order, {
    cascade: true,
  })
  verifications: CourseVerification[];

  @OneToMany(() => TrainingFeedback, (feedback) => feedback.order, {
    cascade: true,
  })
  feedbacks: TrainingFeedback[];

  @OneToMany(() => AuditLog, (log) => log.order, {
    cascade: true,
  })
  auditLogs: AuditLog[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
