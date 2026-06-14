import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum ImportRecordStatus {
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  PENDING = 'PENDING',
}

@Entity('import_records')
export class ImportRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  batchId: number;

  @Column()
  rowNo: number;

  @Column()
  recordNo: string;

  @Column('text')
  rawData: string;

  @Column({
    type: 'simple-enum',
    enum: ImportRecordStatus,
    default: ImportRecordStatus.PENDING,
  })
  status: ImportRecordStatus;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ nullable: true })
  recordId: number;

  @CreateDateColumn()
  createdAt: Date;
}
