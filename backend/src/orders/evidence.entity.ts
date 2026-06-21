import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { KnowledgeOrder } from './order.entity';
import { User } from '../auth/user.entity';

export type EvidenceType = 'SCREENSHOT' | 'LOG' | 'AUDIO' | 'DOCUMENT' | 'OTHER';

@Entity('evidence_files')
export class EvidenceFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  fileName: string;

  @Column({ length: 128 })
  storedName: string;

  @Column({ type: 'varchar', length: 32, default: 'OTHER' })
  evidenceType: EvidenceType;

  @Column({ length: 500, nullable: true })
  description: string;

  @Column({ length: 32, default: 'pending' })
  verifyStatus: string;

  @Column({ nullable: true })
  uploadedById: string;
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'uploadedById' })
  uploadedBy?: User;

  @Column()
  orderId: string;
  @ManyToOne(() => KnowledgeOrder, (o) => o.evidences, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: KnowledgeOrder;

  @CreateDateColumn()
  createdAt: Date;
}
