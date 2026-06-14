import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('audit_notes')
export class AuditNote {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  recordId: number;

  @Column('text')
  note: string;

  @Column()
  authorId: number;

  @Column()
  authorName: string;

  @CreateDateColumn()
  createdAt: Date;
}
