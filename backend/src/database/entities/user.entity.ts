import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { MakeUpApplication } from './makeup-application.entity';
import { ProcessRecord } from './process-record.entity';
import { AuditLog } from './audit-log.entity';
import { ExceptionRecord } from './exception-record.entity';

export enum UserRole {
  TEACHER_AFFAIRS = 'teacher_affairs',
  CLASS_TEACHER = 'class_teacher',
  PRINCIPAL = 'principal',
}

@Entity('users')
export class User {
  @ApiProperty({ description: '用户ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '用户名' })
  @Column({ unique: true })
  username: string;

  @ApiProperty({ description: '密码' })
  @Column()
  password: string;

  @ApiProperty({ description: '角色', enum: UserRole })
  @Column({
    type: 'simple-enum',
    enum: UserRole,
  })
  role: UserRole;

  @ApiProperty({ description: '姓名' })
  @Column()
  name: string;

  @ApiProperty({ description: '手机号' })
  @Column({ nullable: true })
  phone: string;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(
    () => MakeUpApplication,
    (app) => app.creator,
  )
  createdApplications: MakeUpApplication[];

  @OneToMany(
    () => MakeUpApplication,
    (app) => app.assignee,
  )
  assignedApplications: MakeUpApplication[];

  @OneToMany(
    () => MakeUpApplication,
    (app) => app.verifier,
  )
  verifiedApplications: MakeUpApplication[];

  @OneToMany(
    () => ProcessRecord,
    (record) => record.operator,
  )
  processRecords: ProcessRecord[];

  @OneToMany(
    () => AuditLog,
    (log) => log.operator,
  )
  auditLogs: AuditLog[];

  @OneToMany(
    () => ExceptionRecord,
    (record) => record.operator,
  )
  exceptionRecords: ExceptionRecord[];
}
