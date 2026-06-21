import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export type UserRole = 'CS_AGENT' | 'QC_SUPERVISOR' | 'CS_MANAGER' | 'ADMIN';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 64 })
  username: string;

  @Column({ length: 128 })
  displayName: string;

  @Column({ type: 'varchar', length: 32, default: 'CS_AGENT' })
  role: UserRole;

  @Column({ length: 128, select: false })
  passwordHash: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
