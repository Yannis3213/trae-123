import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  VersionColumn,
} from 'typeorm';
import { LeaseStatus, ProcessStage } from '../constants/enums';
import { User } from './user.entity';
import { ProcessTrace } from './process-trace.entity';
import { Attachment } from './attachment.entity';

@Entity('lease_applications')
export class LeaseApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  leaseNo: string;

  @Column()
  tenantName: string;

  @Column()
  idCardNo: string;

  @Column()
  phone: string;

  @Column()
  roomNo: string;

  @Column()
  roomType: string;

  @Column('decimal', { precision: 10, scale: 2 })
  monthlyRent: number;

  @Column('int')
  leaseMonths: number;

  @Column('date')
  startDate: string;

  @Column('date')
  endDate: string;

  @Column({
    type: 'simple-enum',
    enum: LeaseStatus,
    default: LeaseStatus.PENDING,
  })
  status: LeaseStatus;

  @Column({
    type: 'simple-enum',
    enum: ProcessStage,
    default: ProcessStage.TENANT_SIGNING,
  })
  currentStage: ProcessStage;

  @ManyToOne(() => User, (user) => user.createdLeases, { eager: true })
  @JoinColumn({ name: 'createdBy' })
  createdBy: User;

  @ManyToOne(() => User, (user) => user.assignedLeases, {
    nullable: true,
    eager: true,
  })
  @JoinColumn({ name: 'assignedTo' })
  assignedTo: User | null;

  @ManyToOne(() => User, (user) => user.reviewedLeases, {
    nullable: true,
    eager: true,
  })
  @JoinColumn({ name: 'reviewedBy' })
  reviewedBy: User | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ default: false })
  isOverdue: boolean;

  @Column('int', { default: 0 })
  overdueHours: number;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ default: false })
  hasMissingDocs: boolean;

  @Column({ type: 'text', nullable: true })
  missingDocList: string | null;

  @VersionColumn({ default: 1 })
  version: number;

  @OneToMany(() => ProcessTrace, (trace) => trace.leaseApplication)
  traces: ProcessTrace[];

  @OneToMany(() => Attachment, (attachment) => attachment.leaseApplication)
  attachments: Attachment[];
}
