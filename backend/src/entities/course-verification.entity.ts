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

export type VerificationStatus = 'normal' | 'overdue';

@Entity('course_verifications')
export class CourseVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CourseOrder, (order) => order.verifications, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'orderId' })
  order: CourseOrder;

  @Column()
  orderId: string;

  @Column({ type: 'datetime' })
  verificationTime: Date;

  @Column('int')
  sessionsUsed: number;

  @Column()
  coachName: string;

  @Column({ default: '' })
  signatureImage: string;

  @Column({
    type: 'simple-enum',
    enum: ['normal', 'overdue'],
    default: 'normal',
  })
  status: VerificationStatus;

  @Column({ type: 'text', default: '' })
  remark: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ nullable: true })
  operatorId: string;

  @CreateDateColumn()
  createdAt: Date;
}
