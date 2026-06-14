import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { CertReceipt } from './cert-receipt.entity';
import { CertStatus } from '../common/enums/cert-status.enum';
import { ActionType } from '../common/enums/action-type.enum';

@Entity('process_records')
export class ProcessRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  certReceiptId: number;

  @Column({
    type: 'text',
  })
  actionType: ActionType;

  @Column({
    type: 'text',
    nullable: true,
  })
  fromStatus: CertStatus;

  @Column({
    type: 'text',
    nullable: true,
  })
  toStatus: CertStatus;

  @Column()
  operatorId: number;

  @Column()
  operatorName: string;

  @Column({ nullable: true })
  processResult: string;

  @Column({ nullable: true })
  rejectReason: string;

  @Column({ type: 'text', nullable: true })
  evidenceFiles: string;

  @Column({ nullable: true })
  remark: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  processedAt: Date;

  @ManyToOne(() => CertReceipt, (c) => c.processRecords)
  @JoinColumn({ name: 'certReceiptId' })
  certReceipt: CertReceipt;

  getEvidenceFilesList(): string[] {
    if (!this.evidenceFiles) return [];
    try {
      return JSON.parse(this.evidenceFiles);
    } catch {
      return this.evidenceFiles.split(',').filter(Boolean);
    }
  }

  setEvidenceFilesList(files: string[]): void {
    this.evidenceFiles = JSON.stringify(files || []);
  }
}
