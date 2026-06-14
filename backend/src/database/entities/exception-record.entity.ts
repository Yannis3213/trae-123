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

export enum ExceptionCategory {
  MATERIAL = 'material',
  PERMISSION = 'permission',
  TIME = 'time',
  STATUS = 'status',
}

@Entity('exception_records')
export class ExceptionRecord {
  @ApiProperty({ description: '异常记录ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '申请ID' })
  @Column()
  applicationId: number;

  @ManyToOne(
    () => MakeUpApplication,
    (app) => app.exceptionRecords,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'applicationId' })
  application: MakeUpApplication;

  @ApiProperty({ description: '操作人ID' })
  @Column()
  operatorId: number;

  @ManyToOne(
    () => User,
    (user) => user.exceptionRecords,
  )
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @ApiProperty({ description: '异常类别', enum: ExceptionCategory })
  @Column({
    type: 'simple-enum',
    enum: ExceptionCategory,
    name: 'category',
  })
  category: ExceptionCategory;

  @ApiProperty({ description: '异常原因' })
  @Column({ type: 'text' })
  reason: string;

  @ApiProperty({ description: '是否已解决' })
  @Column({ default: false })
  resolved: boolean;

  @ApiProperty({ description: '解决时间' })
  @Column({ type: 'datetime', nullable: true })
  resolvedAt: Date;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createdAt: Date;
}
