import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum ExceptionType {
  MATERIAL = 'MATERIAL',
  TIME = 'TIME',
  QUALITY = 'QUALITY',
  LACK_OF_MATERIAL = 'LACK_OF_MATERIAL',
  OVERDUE = 'OVERDUE',
  STATUS_CONFLICT = 'STATUS_CONFLICT',
  OTHER = 'OTHER',
}

export const ExceptionTypeLabel: Record<ExceptionType, string> = {
  [ExceptionType.MATERIAL]: '材料问题',
  [ExceptionType.TIME]: '时间问题',
  [ExceptionType.QUALITY]: '质量问题',
  [ExceptionType.LACK_OF_MATERIAL]: '缺材料',
  [ExceptionType.OVERDUE]: '逾期',
  [ExceptionType.STATUS_CONFLICT]: '状态冲突',
  [ExceptionType.OTHER]: '其他问题',
};

export const ExceptionTypeStatusMap: Partial<Record<ExceptionType, string>> = {
  [ExceptionType.LACK_OF_MATERIAL]: 'LACK_OF_MATERIAL',
  [ExceptionType.OVERDUE]: 'OVERDUE',
};

@Entity('exception_reasons')
export class ExceptionReason {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  recordId: number;

  @Column({
    type: 'simple-enum',
    enum: ExceptionType,
  })
  type: ExceptionType;

  @Column('text')
  reason: string;

  @Column()
  operatorId: number;

  @Column({ nullable: true })
  operatorName?: string;

  @Column({ type: 'text', nullable: true })
  remark?: string;

  @CreateDateColumn()
  createdAt: Date;
}
