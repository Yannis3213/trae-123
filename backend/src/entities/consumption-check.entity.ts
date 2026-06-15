import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum CheckResult {
  PASS = 'PASS',
  FAIL = 'FAIL',
}

@Entity('consumption_checks')
export class ConsumptionCheck {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  requisitionId: number;

  @Column({ type: 'date' })
  checkDate: string;

  @Column('decimal', { precision: 10, scale: 2 })
  actualConsumption: number;

  @Column('decimal', { precision: 10, scale: 2 })
  theoreticalConsumption: number;

  @Column('decimal', { precision: 10, scale: 2 })
  difference: number;

  @Column()
  checkOperator: string;

  @Column({
    type: 'simple-enum',
    enum: CheckResult,
  })
  checkResult: CheckResult;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @Column({ nullable: true })
  attachmentUrl: string;

  @CreateDateColumn()
  createdAt: Date;
}
