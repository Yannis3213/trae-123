import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';
import { Role } from '../types';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  password: string;

  @Column()
  realName: string;

  @Column({ type: 'text' })
  role: Role;
}
