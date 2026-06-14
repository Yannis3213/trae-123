import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from './user.entity';
import { Attachment } from './attachment.entity';
import { ProcessRecord } from './process-record.entity';
import { AuditLog } from './audit-log.entity';
import { ExceptionRecord } from './exception-record.entity';

export enum ApplicationStatus {
  PENDING_SUBMIT = 'pending_submit',
  PENDING_ACCEPT = 'pending_accept',
  ACCEPTED = 'accepted',
  VERIFIED = 'verified',
  ARCHIVED = 'archived',
  REJECTED = 'rejected',
  RETURNED = 'returned',
}

export enum ApplicationPriority {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

@Entity('makeup_applications')
export class MakeUpApplication {
  @ApiProperty({ description: '申请ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '申请编号' })
  @Column({ unique: true })
  code: string;

  @ApiProperty({ description: '学生姓名' })
  @Column()
  studentName: string;

  @ApiProperty({ description: '年级' })
  @Column()
  grade: string;

  @ApiProperty({ description: '课程类型' })
  @Column({ name: 'courseType' })
  courseType: string;

  @ApiProperty({ description: '原上课日期' })
  @Column({ type: 'date', name: 'originalDate' })
  originalDate: string;

  @ApiProperty({ description: '补课日期' })
  @Column({ type: 'date', name: 'makeUpDate' })
  makeUpDate: string;

  @ApiProperty({ description: '开始时间' })
  @Column()
  startTime: string;

  @ApiProperty({ description: '结束时间' })
  @Column()
  endTime: string;

  @ApiProperty({ description: '申请原因' })
  @Column({ type: 'text' })
  reason: string;

  @ApiProperty({ description: '状态', enum: ApplicationStatus })
  @Column({
    type: 'simple-enum',
    enum: ApplicationStatus,
    default: ApplicationStatus.PENDING_SUBMIT,
  })
  status: ApplicationStatus;

  @ApiProperty({ description: '优先级', enum: ApplicationPriority })
  @Column({
    type: 'simple-enum',
    enum: ApplicationPriority,
    default: ApplicationPriority.MEDIUM,
  })
  priority: ApplicationPriority;

  @ApiProperty({ description: '截止日期' })
  @Column({ type: 'date', nullable: true })
  deadline: string;

  @ApiProperty({ description: '班主任ID' })
  @Column({ nullable: true })
  assigneeId: number;

  @ManyToOne(
    () => User,
    (user) => user.assignedApplications,
    { nullable: true },
  )
  @JoinColumn({ name: 'assigneeId' })
  assignee: User;

  @ApiProperty({ description: '教务老师ID' })
  @Column({ nullable: true })
  creatorId: number;

  @ManyToOne(
    () => User,
    (user) => user.createdApplications,
    { nullable: true },
  )
  @JoinColumn({ name: 'creatorId' })
  creator: User;

  @ApiProperty({ description: '校长ID' })
  @Column({ nullable: true })
  verifierId: number;

  @ManyToOne(
    () => User,
    (user) => user.verifiedApplications,
    { nullable: true },
  )
  @JoinColumn({ name: 'verifierId' })
  verifier: User;

  @ApiProperty({ description: '版本号', default: 1 })
  @Column({ default: 1 })
  version: number;

  @ApiProperty({ description: '是否材料齐全' })
  @Column({ default: false })
  materialComplete: boolean;

  @ApiProperty({ description: '是否需要附件' })
  @Column({ default: false })
  attachmentRequired: boolean;

  @ApiProperty({ description: '是否有附件' })
  @Column({ default: false })
  hasAttachment: boolean;

  @ApiProperty({ description: '请假证明材料' })
  @Column({ nullable: true, length: 2000 })
  leaveProof: string;

  @ApiProperty({ description: '补课完成凭证' })
  @Column({ nullable: true, length: 2000 })
  makeUpProof: string;

  @ApiProperty({ description: '课时核销数量' })
  @Column({ type: 'float', nullable: true, default: 0 })
  hoursUsed: number;

  @ApiProperty({ description: '家长是否确认' })
  @Column({ default: false })
  parentConfirm: boolean;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
  updatedAt: Date;

  @ApiProperty({ description: '删除时间' })
  @DeleteDateColumn()
  deletedAt: Date;

  @OneToMany(
    () => Attachment,
    (att) => att.application,
    { cascade: true },
  )
  attachments: Attachment[];

  @OneToMany(
    () => ProcessRecord,
    (record) => record.application,
    { cascade: true },
  )
  processRecords: ProcessRecord[];

  @OneToMany(
    () => AuditLog,
    (log) => log.application,
    { cascade: true },
  )
  auditLogs: AuditLog[];

  @OneToMany(
    () => ExceptionRecord,
    (record) => record.application,
    { cascade: true },
  )
  exceptionRecords: ExceptionRecord[];
}
