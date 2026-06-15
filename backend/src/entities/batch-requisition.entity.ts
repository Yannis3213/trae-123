import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('batch_requisitions')
export class BatchRequisition {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  requisitionId: number;

  @Column()
  batchNo: string;

  @Column()
  pens: string;

  @Column('decimal', { precision: 10, scale: 2 })
  quantity: number;

  @Column()
  unit: string;

  @Column()
  operator: string;

  @Column({ type: 'date' })
  requisitionDate: string;

  @Column({ nullable: true })
  attachmentUrl: string;

  @CreateDateColumn()
  createdAt: Date;
}
