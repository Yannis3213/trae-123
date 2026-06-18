import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { InspectionOrder, SourceModule, InspectionStatus } from './inspection-order.entity';

@Entity('processing_records')
export class ProcessingRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'simple-enum',
    enum: SourceModule,
  })
  sourceModule: SourceModule;

  @Column({
    type: 'simple-enum',
    enum: InspectionStatus,
  })
  fromStatus: InspectionStatus;

  @Column({
    type: 'simple-enum',
    enum: InspectionStatus,
  })
  toStatus: InspectionStatus;

  @Column({ type: 'text', nullable: true })
  remark: string;

  @Column({ nullable: true })
  evidenceUrl: string;

  @Column({ nullable: true })
  abnormalReason: string;

  @Column()
  operatorId: string;

  @Column()
  operatorName: string;

  @ManyToOne(() => InspectionOrder, (order) => order.processingRecords)
  @JoinColumn({ name: 'inspectionOrderId' })
  inspectionOrder: InspectionOrder;

  @Column()
  inspectionOrderId: string;

  @CreateDateColumn()
  createdAt: Date;
}
