import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
} from 'typeorm';
import { AuditTrail } from './audit-trail.entity';
import { CertificateStatus, Priority, Role, ProcessingResult } from '../types';

@Entity('certificate_applications')
export class CertificateApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  applicationNo: string;

  @Column()
  studentName: string;

  @Column()
  idCardNo: string;

  @Column()
  certificateType: string;

  @Column()
  certificateLevel: string;

  @Column()
  applyDate: string;

  @Column()
  deadline: string;

  @Column({ default: '待签收' })
  status: CertificateStatus;

  @Column({ default: '中' })
  priority: Priority;

  @Column({ default: '招生顾问' })
  currentHandlerRole: Role;

  @Column()
  currentHandler: string;

  @Column()
  responsiblePerson: string;

  @Column({ default: '' })
  exceptionTag: string;

  @Column({ type: 'simple-json' })
  attachments: { name: string; url: string; uploadedBy: string; uploadedAt: string }[];

  @Column({ nullable: true })
  processingResult: ProcessingResult | null;

  @Column({ default: '' })
  processingNote: string;

  @Column({ default: '' })
  returnReason: string;

  @Column({ default: 1 })
  version: number;

  @Column({ default: '' })
  auditRemark: string;

  @Column({ default: '' })
  finalOpinion: string;

  @Column({ default: false })
  isFinalized: boolean;

  @Column({ default: '' })
  completedAt: string;

  @Column({ default: '' })
  finalHandler: string;

  @Column({ default: false })
  isMonthEndQueue: boolean;

  @Column({ default: '无' })
  warningLevel: string;

  @Column({ default: () => "datetime('now')" })
  createdAt: string;

  @Column({ default: () => "datetime('now')" })
  updatedAt: string;

  @OneToMany(() => AuditTrail, (audit) => audit.application)
  auditTrails: AuditTrail[];
}
