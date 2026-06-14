import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { CertReceipt } from './cert-receipt.entity';
import { ExceptionType } from '../common/enums/exception-type.enum';

@Entity('exception_reasons')
export class ExceptionReason {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  certReceiptId: number;

  @Column({
    type: 'text',
  })
  type: ExceptionType;

  @Column()
  description: string;

  @Column()
  reportedBy: number;

  @CreateDateColumn()
  reportedAt: Date;

  @Column({ default: false })
  resolved: boolean;

  @Column({ type: 'datetime', nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  resolverId: number;

  @ManyToOne(() => CertReceipt, (c) => c.exceptionReasons)
  @JoinColumn({ name: 'certReceiptId' })
  certReceipt: CertReceipt;
}
