import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { LeaseApplication } from './lease-application.entity';

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(
    () => LeaseApplication,
    (lease) => lease.attachments,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'leaseApplicationId' })
  leaseApplication: LeaseApplication;

  @Column()
  leaseApplicationId: string;

  @Column()
  fileName: string;

  @Column()
  fileType: string;

  @Column('bigint')
  fileSize: number;

  @Column()
  uploadedBy: string;

  @CreateDateColumn()
  uploadedAt: Date;
}
