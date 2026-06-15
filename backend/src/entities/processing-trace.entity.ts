import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';
import { UserRole } from './user.entity';

@Entity('processing_traces')
export class ProcessingTrace {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  requisitionId: number;

  @Column()
  operator: string;

  @Column({
    type: 'simple-enum',
    enum: UserRole,
  })
  operatorRole: UserRole;

  @Column()
  action: string;

  @Column({ nullable: true })
  oldStatus: string;

  @Column({ nullable: true })
  newStatus: string;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @CreateDateColumn()
  createdAt: Date;
}
