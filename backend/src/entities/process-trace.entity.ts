import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ProcessStage, ExceptionType } from '../constants/enums';
import { LeaseApplication } from './lease-application.entity';
import { User } from './user.entity';

@Entity('process_traces')
export class ProcessTrace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(
    () => LeaseApplication,
    (lease) => lease.traces,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'leaseApplicationId' })
  leaseApplication: LeaseApplication;

  @Column()
  leaseApplicationId: string;

  @ManyToOne(() => User, { eager: true, nullable: true })
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @Column({ nullable: true })
  operatorId: string;

  @Column()
  operatorName: string;

  @Column()
  operatorRole: string;

  @Column()
  action: string;

  @Column({ nullable: true })
  fromStatus: string;

  @Column({ nullable: true })
  toStatus: string;

  @Column({
    type: 'simple-enum',
    enum: ProcessStage,
    nullable: true,
  })
  stage: ProcessStage;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @Column({ type: 'text', nullable: true })
  failureReason: string;

  @Column({
    type: 'simple-enum',
    enum: ExceptionType,
    nullable: true,
  })
  exceptionType: ExceptionType;

  @CreateDateColumn()
  createdAt: Date;
}
