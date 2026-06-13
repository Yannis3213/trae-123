import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity('statistics')
export class Statistic {
  @ApiProperty({ description: '统计ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '统计日期' })
  @Index({ unique: true })
  @Column({ type: 'date' })
  date: string;

  @ApiProperty({ description: '总申请数' })
  @Column({ default: 0 })
  total: number;

  @ApiProperty({ description: '已完成数' })
  @Column({ default: 0 })
  completed: number;

  @ApiProperty({ description: '待处理数' })
  @Column({ default: 0 })
  pending: number;

  @ApiProperty({ description: '已拒绝数' })
  @Column({ default: 0 })
  rejected: number;

  @ApiProperty({ description: '已逾期数' })
  @Column({ default: 0 })
  overdue: number;
}
