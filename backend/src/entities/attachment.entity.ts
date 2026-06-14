import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum AttachmentCategory {
  EVIDENCE = 'EVIDENCE',
  RECEIPT = 'RECEIPT',
  OTHER = 'OTHER',
}

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  recordId: number;

  @Column()
  fileName: string;

  @Column()
  fileType: string;

  @Column()
  fileSize: number;

  @Column()
  fileUrl: string;

  @Column()
  uploadedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({
    type: 'simple-enum',
    enum: AttachmentCategory,
    default: AttachmentCategory.OTHER,
  })
  category: AttachmentCategory;
}
