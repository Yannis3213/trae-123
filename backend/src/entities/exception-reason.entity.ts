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

export enum ExceptionCategory {
  MATERIAL_MISSING = 'material_missing',
  TIMEOUT = 'timeout',
  STATUS_CONFLICT = 'status_conflict',
  DATA_ERROR = 'data_error',
  DUPLICATE = 'duplicate',
  OTHER = 'other',
}

@Entity('exception_reasons')
export class ExceptionReason {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'simple-enum',
    enum: ExceptionCategory,
  })
  category: ExceptionCategory;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  resolution: string;

  @Column({ default: false })
  resolved: boolean;

  @Column({ nullable: true })
  resolvedAt: string;

  @ManyToOne(() => MediaInvitation, (inv) => inv.exceptionReasons, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'invitationId' })
  invitation: MediaInvitation;

  @Column()
  invitationId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reportedById' })
  reportedBy: User;

  @Column({ nullable: true })
  reportedById: string;

  @CreateDateColumn()
  createdAt: Date;
}
