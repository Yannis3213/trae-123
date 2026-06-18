import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AttachmentRequiredType } from '../../common/enums/application.enum';
import { SlaughterApplication } from './application.entity';

@Entity('application_attachments')
export class ApplicationAttachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  applicationId: string;

  @Column({ type: 'varchar', length: 60 })
  attachmentType: AttachmentRequiredType;

  @Column({ length: 200 })
  fileName: string;

  @Column({ length: 500 })
  filePath: string;

  @Column({ type: 'bigint', nullable: true })
  fileSize: number;

  @Column({ length: 100, nullable: true })
  fileType: string;

  @Column({ length: 36, nullable: true })
  uploadedBy: string;

  @Column({ default: true })
  isValid: boolean;

  @ManyToOne(() => SlaughterApplication, (app) => app.attachments)
  @JoinColumn({ name: 'applicationId' })
  application: SlaughterApplication;

  @CreateDateColumn()
  createdAt: Date;
}
