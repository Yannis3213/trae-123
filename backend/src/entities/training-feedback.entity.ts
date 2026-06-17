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

@Entity('training_feedbacks')
export class TrainingFeedback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CourseOrder, (order) => order.feedbacks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'orderId' })
  order: CourseOrder;

  @Column()
  orderId: string;

  @Column({ type: 'datetime' })
  trainingDate: Date;

  @Column('int')
  trainingDuration: number;

  @Column({ type: 'text', default: '' })
  trainingContent: string;

  @Column({ default: 0 })
  satisfactionScore: number;

  @Column({ default: '' })
  memberComment: string;

  @Column({ default: false })
  hasPhotoEvidence: boolean;

  @Column({ default: false })
  hasVideoEvidence: boolean;

  @Column({ default: '' })
  evidenceRemark: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ nullable: true })
  operatorId: string;

  @CreateDateColumn()
  createdAt: Date;
}
