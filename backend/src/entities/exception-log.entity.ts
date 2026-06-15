import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum ExceptionType {
  VERIFY_ERROR = 'VERIFY_ERROR',
  EVIDENCE_MISSING = 'EVIDENCE_MISSING',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  OPERATION_ERROR = 'OPERATION_ERROR',
}

@Entity('exception_logs')
export class ExceptionLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  requisitionId: number;

  @Column({
    type: 'simple-enum',
    enum: ExceptionType,
  })
  type: ExceptionType;

  @Column()
  message: string;

  @Column({ type: 'text', nullable: true })
  detail: string;

  @Column()
  operator: string;

  @CreateDateColumn()
  createdAt: Date;
}
