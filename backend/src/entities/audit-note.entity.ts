import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { CertReceipt } from './cert-receipt.entity';

@Entity('audit_notes')
export class AuditNote {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  certReceiptId: number;

  @Column()
  operatorId: number;

  @Column()
  operatorName: string;

  @Column()
  action: string;

  @Column()
  content: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => CertReceipt, (c) => c.auditNotes)
  @JoinColumn({ name: 'certReceiptId' })
  certReceipt: CertReceipt;
}
