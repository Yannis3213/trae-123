import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('processing_logs')
export class ProcessingLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  recordId: number;

  @Column()
  action: string;

  @Column({ nullable: true })
  fromStatus: string;

  @Column({ nullable: true })
  toStatus: string;

  @Column()
  operatorId: number;

  @Column()
  operatorName: string;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @Column({ type: 'simple-array', nullable: true })
  evidenceIds: number[];

  @CreateDateColumn()
  createdAt: Date;
}
