import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { InspectionOrder } from './inspection-order.entity';

@Entity('audit_notes')
export class AuditNote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  content: string;

  @Column()
  operatorId: string;

  @Column()
  operatorName: string;

  @Column({ default: 'system' })
  noteType: string;

  @ManyToOne(() => InspectionOrder, (order) => order.auditNotes)
  @JoinColumn({ name: 'inspectionOrderId' })
  inspectionOrder: InspectionOrder;

  @Column()
  inspectionOrderId: string;

  @CreateDateColumn()
  createdAt: Date;
}
