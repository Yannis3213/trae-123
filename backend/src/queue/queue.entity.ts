import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { KnowledgeOrder, WarningLevel } from '../orders/order.entity';
import { User } from '../auth/user.entity';

export type QueueStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';

@Entity('monthly_queue')
export class MonthlyQueue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  orderId: string;

  @ManyToOne(() => KnowledgeOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order?: KnowledgeOrder;

  @Column({ type: 'varchar', length: 7 })
  monthTag: string;

  @Column({ nullable: true })
  ownerId: string | null;
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'ownerId' })
  owner?: User;

  @Column({ type: 'date', nullable: true })
  deadline: string | null;

  @Column({ type: 'varchar', length: 32, default: 'NORMAL' })
  warningLevel: WarningLevel;

  @Column({ type: 'varchar', length: 32, default: 'OPEN' })
  queueStatus: QueueStatus;

  @Column({ type: 'int', default: 0 })
  reminderCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
