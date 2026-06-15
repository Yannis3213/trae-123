import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { MediaInvitation } from './media-invitation.entity';
import { AuditLog } from './audit-log.entity';

export enum UserRole {
  ACCOUNT_MANAGER = 'account_manager',
  INVITATION_REGISTRAR = 'invitation_registrar',
  INVITATION_SUPERVISOR = 'invitation_supervisor',
  REVIEW_LEADER = 'review_leader',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  passwordHash: string;

  @Column()
  displayName: string;

  @Column({
    type: 'simple-enum',
    enum: UserRole,
  })
  role: UserRole;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => MediaInvitation, (inv) => inv.createdBy)
  createdInvitations: MediaInvitation[];

  @OneToMany(() => AuditLog, (log) => log.user)
  auditLogs: AuditLog[];
}
