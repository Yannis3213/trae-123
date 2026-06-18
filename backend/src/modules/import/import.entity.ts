import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ImportRecordStatus, AuditType, ExceptionType } from '../../common/enums/application.enum';

@Entity('import_batches')
export class ImportBatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 50 })
  batchNo: string;

  @Column({ length: 200, nullable: true })
  fileName: string;

  @Column({ type: 'int', default: 0 })
  totalCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  failedCount: number;

  @Column({ type: 'varchar', length: 20, default: ImportRecordStatus.PARTIAL })
  status: ImportRecordStatus;

  @Column({ length: 36, nullable: true })
  importedBy: string;

  @Column({ length: 50, nullable: true })
  importedByName: string;

  @Column({ length: 500, nullable: true })
  remark: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('import_records')
export class ImportRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  batchId: string;

  @Column({ type: 'int' })
  rowIndex: number;

  @Column({ length: 50, nullable: true })
  applicationNo: string;

  @Column({ type: 'boolean', default: false })
  isSuccess: boolean;

  @Column({ length: 1000, nullable: true })
  errorMessage: string;

  @Column({ length: 36, nullable: true })
  generatedApplicationId: string;

  @Column({ type: 'simple-json', nullable: true })
  rowData: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, default: AuditType.OTHER })
  auditType: AuditType;

  @Column({ length: 36, nullable: true })
  relatedId: string;

  @Column({ length: 36, nullable: true })
  relatedBatchId: string;

  @Column({ length: 500, nullable: true })
  actionDetail: string;

  @Column({ type: 'simple-json', nullable: true })
  changedData: Record<string, any> & { exceptionType?: ExceptionType };

  @Column({ length: 36, nullable: true })
  operatorId: string;

  @Column({ length: 50, nullable: true })
  operatorName: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  operatorRole: string;

  @Column({ length: 500, nullable: true })
  ipAddress: string;

  @CreateDateColumn()
  createdAt: Date;
}
