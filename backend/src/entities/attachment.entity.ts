import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { CertReceipt } from './cert-receipt.entity';

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  certReceiptId: number;

  @Column()
  fileName: string;

  @Column()
  fileType: string;

  @Column()
  fileSize: number;

  @Column()
  fileUrl: string;

  @Column()
  uploadedBy: number;

  @CreateDateColumn()
  uploadedAt: Date;

  @ManyToOne(() => CertReceipt, (c) => c.attachments)
  @JoinColumn({ name: 'certReceiptId' })
  certReceipt: CertReceipt;
}
