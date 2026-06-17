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

@Entity('course_bookings')
export class CourseBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CourseOrder, (order) => order.bookings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'orderId' })
  order: CourseOrder;

  @Column()
  orderId: string;

  @Column({ type: 'datetime' })
  bookingTime: Date;

  @Column()
  coachName: string;

  @Column({ default: '' })
  venue: string;

  @Column({ default: false })
  hasContract: boolean;

  @Column({ default: false })
  hasIdCard: boolean;

  @Column({ default: false })
  hasHealthDeclaration: boolean;

  @Column({ default: '' })
  materialRemark: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ nullable: true })
  operatorId: string;

  @Column({ default: false })
  isComplete: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
