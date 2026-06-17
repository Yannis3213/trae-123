import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CertificateApplication } from './certificate-application.entity';

@Entity('audit_trails')
export class AuditTrail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  applicationId: string;

  @Column()
  action: string;

  @Column()
  operatorRole: string;

  @Column()
  operator: string;

  @Column({ default: '' })
  fromStatus: string;

  @Column({ default: '' })
  toStatus: string;

  @Column({ default: '' })
  processingResult: string;

  @Column({ default: '' })
  returnReason: string;

  @Column({ default: '' })
  remark: string;

  @Column({ default: '' })
  batchResult: string;

  @Column({ default: '' })
  batchError: string;

  @Column({ default: '' })
  failureType: string;

  @Column({ default: '' })
  currentStatus: string;

  @Column({ default: 1 })
  version: number;

  @Column({ default: () => "datetime('now')" })
  createdAt: string;

  @ManyToOne(() => CertificateApplication, (app) => app.auditTrails)
  @JoinColumn({ name: 'applicationId' })
  application: CertificateApplication;
}
