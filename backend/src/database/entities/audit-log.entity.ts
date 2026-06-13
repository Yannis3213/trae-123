import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { MakeUpApplication } from './makeup-application.entity';
import { User } from './user.entity';

@Entity('audit_logs')
export class AuditLog {
  @ApiProperty({ description: '日志ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '申请ID' })
  @Column({ nullable: true })
  applicationId: number;

  @ManyToOne(
    () => MakeUpApplication,
    (app) => app.auditLogs,
    { nullable: true, onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'applicationId' })
  application: MakeUpApplication;

  @ApiProperty({ description: '操作人ID' })
  @Column()
  operatorId: number;

  @ManyToOne(
    () => User,
    (user) => user.auditLogs,
  )
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @ApiProperty({ description: '操作动作' })
  @Column()
  action: string;

  @ApiProperty({ description: '操作详情' })
  @Column({ type: 'text', nullable: true })
  detail: string;

  @ApiProperty({ description: 'IP地址' })
  @Column({ nullable: true })
  ip: string;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createdAt: Date;
}
