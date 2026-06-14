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

@Entity('process_records')
export class ProcessRecord {
  @ApiProperty({ description: '记录ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '申请ID' })
  @Column()
  applicationId: number;

  @ManyToOne(
    () => MakeUpApplication,
    (app) => app.processRecords,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'applicationId' })
  application: MakeUpApplication;

  @ApiProperty({ description: '操作人ID' })
  @Column()
  operatorId: number;

  @ManyToOne(
    () => User,
    (user) => user.processRecords,
  )
  @JoinColumn({ name: 'operatorId' })
  operator: User;

  @ApiProperty({ description: '操作动作' })
  @Column()
  action: string;

  @ApiProperty({ description: '原状态' })
  @Column({ nullable: true })
  fromStatus: string;

  @ApiProperty({ description: '目标状态' })
  @Column({ nullable: true })
  toStatus: string;

  @ApiProperty({ description: '备注' })
  @Column({ type: 'text', nullable: true })
  remark: string;

  @ApiProperty({ description: '证据材料' })
  @Column({ type: 'text', nullable: true })
  evidence: string;

  @ApiProperty({ description: '额外数据（JSON格式）' })
  @Column({ type: 'simple-json', nullable: true, name: 'extraData' })
  extraData: Record<string, any>;

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
  createdAt: Date;
}
