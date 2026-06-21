import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { KnowledgeOrder } from '../orders/order.entity';
import { User } from '../auth/user.entity';

export type AuditAction = 'CREATE' | 'UPDATE' | 'ADVANCE' | 'ADVANCE_FAILED' | 'ARCHIVE' | 'REJECT' | 'BATCH_ADVANCE' | 'NOTE' | 'UPLOAD_EVIDENCE';

@Entity('audit_trails')
export class AuditTrail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  orderId: string;

  @ManyToOne(() => KnowledgeOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order?: KnowledgeOrder;

  @Column({ type: 'varchar', length: 32 })
  action: AuditAction;

  @Column({ type: 'simple-json', nullable: true })
  before: unknown;

  @Column({ type: 'simple-json', nullable: true })
  after: unknown;

  @Column({ type: 'simple-json', nullable: true })
  detail: unknown;

  @Column({ type: 'text', nullable: true })
  note: string;

  @Column({ nullable: true })
  actorId: string;

  @Column({ length: 64, nullable: true })
  actorName: string;

  @Column({ length: 32, nullable: true })
  actorRole: string;

  @CreateDateColumn()
  createdAt: Date;
}
