import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CourseOrder } from './course-order.entity';
import { User } from './user.entity';

export type AuditAction =
  | 'create'
  | 'submit'
  | 'return'
  | 'review'
  | 'verify'
  | 'complete'
  | 'fix'
  | 'abnormal'
  | 'save_verification'
  | 'save_feedback'
  | 'timeout_disposal'
  | 'resolve_conflict';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CourseOrder, (order) => order.auditLogs, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'orderId' })
  order: CourseOrder;

  @Column()
  orderId: string;

  @Column({
    type: 'simple-enum',
    enum: [
      'create',
      'submit',
      'return',
      'review',
      'verify',
      'complete',
      'fix',
      'abnormal',
      'save_verification',
      'save_feedback',
      'timeout_disposal',
      'resolve_conflict',
    ],
  })
  action: AuditAction;

  @Column({ default: '' })
  actionName: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'text', default: '' })
  abnormalReason: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ nullable: true })
  operatorId: string;

  @Column({ default: '' })
  operatorName: string;

  @Column({ default: '' })
  operatorRole: string;

  @Column({ default: '' })
  fromStatus: string;

  @Column({ default: '' })
  toStatus: string;

  @Column({ default: '' })
  nodeName: string;

  @Column({ default: false })
  isAbnormal: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
