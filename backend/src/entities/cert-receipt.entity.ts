import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { CertStatus } from '../common/enums/cert-status.enum';
import { Priority } from '../common/enums/priority.enum';
import { Source } from '../common/enums/source.enum';
import { Attachment } from './attachment.entity';
import { ProcessRecord } from './process-record.entity';
import { AuditNote } from './audit-note.entity';
import { ExceptionReason } from './exception-reason.entity';

@Entity('cert_receipts')
export class CertReceipt {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  receiptNo: string;

  @Column()
  certType: string;

  @Column()
  certName: string;

  @Column()
  certNo: string;

  @Column()
  recipientName: string;

  @Column()
  recipientIdCard: string;

  @Column({ nullable: true })
  recipientPhone: string;

  @Column({ nullable: true })
  receiveAddress: string;

  @Column({
    type: 'text',
    default: CertStatus.DRAFT,
  })
  status: CertStatus;

  @Column({
    type: 'text',
    default: Priority.MEDIUM,
  })
  priority: Priority;

  @Column({ type: 'datetime', nullable: true })
  deadline: Date;

  @Column({ nullable: true })
  responsiblePersonId: number;

  @Column({ nullable: true })
  currentHandlerId: number;

  @Column({ type: 'text', nullable: true })
  exceptionTags: string;

  @Column({ nullable: true })
  importBatchId: number;

  @Column({
    type: 'text',
    default: Source.ONLINE,
  })
  source: Source;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Attachment, (a) => a.certReceipt, { cascade: true })
  attachments: Attachment[];

  @OneToMany(() => ProcessRecord, (p) => p.certReceipt, { cascade: true })
  processRecords: ProcessRecord[];

  @OneToMany(() => AuditNote, (a) => a.certReceipt, { cascade: true })
  auditNotes: AuditNote[];

  @OneToMany(() => ExceptionReason, (e) => e.certReceipt, { cascade: true })
  exceptionReasons: ExceptionReason[];

  getExceptionTagsList(): string[] {
    if (!this.exceptionTags) return [];
    try {
      return JSON.parse(this.exceptionTags);
    } catch {
      return this.exceptionTags.split(',').filter(Boolean);
    }
  }

  setExceptionTagsList(tags: string[]): void {
    this.exceptionTags = JSON.stringify(tags || []);
  }
}
