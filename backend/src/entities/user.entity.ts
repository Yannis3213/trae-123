import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { UserRole } from '../constants/enums';
import { LeaseApplication } from './lease-application.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  password: string;

  @Column({ nullable: true })
  realName: string;

  @Column({
    type: 'simple-enum',
    enum: UserRole,
  })
  role: UserRole;

  @Column({ nullable: true })
  storeName: string;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => LeaseApplication, (lease) => lease.createdBy)
  createdLeases: LeaseApplication[];

  @OneToMany(() => LeaseApplication, (lease) => lease.assignedTo)
  assignedLeases: LeaseApplication[];

  @OneToMany(() => LeaseApplication, (lease) => lease.reviewedBy)
  reviewedLeases: LeaseApplication[];
}
