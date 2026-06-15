import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('feed_stock_ins')
export class FeedStockIn {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  requisitionId: number;

  @Column()
  stockInNo: string;

  @Column()
  supplier: string;

  @Column()
  batchNo: string;

  @Column('decimal', { precision: 10, scale: 2 })
  quantity: number;

  @Column()
  unit: string;

  @Column({ type: 'date' })
  stockInDate: string;

  @Column()
  operator: string;

  @Column({ nullable: true })
  attachmentUrl: string;

  @CreateDateColumn()
  createdAt: Date;
}
