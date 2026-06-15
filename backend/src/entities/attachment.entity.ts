import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { MediaInvitation } from './media-invitation.entity';
import { User } from './user.entity';

export enum AttachmentType {
  INVITATION_LETTER = 'invitation_letter',
  MEDIA_CREDENTIAL = 'media_credential',
  GUEST_CONFIRM_DOC = 'guest_confirm_doc',
  INTERVIEW_AGENDA = 'interview_agenda',
  EVIDENCE = 'evidence',
  OTHER = 'other',
}

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  fileName: string;

  @Column()
  originalName: string;

  @Column()
  mimeType: string;

  @Column({ type: 'bigint' })
  fileSize: number;

  @Column({
    type: 'simple-enum',
    enum: AttachmentType,
    default: AttachmentType.OTHER,
  })
  attachmentType: AttachmentType;

  @Column({ type: 'text', nullable: true })
  description: string;

  @ManyToOne(() => MediaInvitation, (inv) => inv.attachments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'invitationId' })
  invitation: MediaInvitation;

  @Column()
  invitationId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'uploadedById' })
  uploadedBy: User;

  @Column({ nullable: true })
  uploadedById: string;

  @CreateDateColumn()
  createdAt: Date;
}
