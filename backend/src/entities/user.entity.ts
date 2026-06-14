import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum UserRole {
  FIELD_ADMIN = 'FIELD_ADMIN',
  AGRONOMIST = 'AGRONOMIST',
  DIRECTOR = 'DIRECTOR',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  username: string;

  @Column()
  name: string;

  @Column({
    type: 'simple-enum',
    enum: UserRole,
  })
  role: UserRole;

  @Column()
  password: string;

  @CreateDateColumn()
  createdAt: Date;
}
