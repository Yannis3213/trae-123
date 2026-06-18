import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { InspectionOrder, SourceModule } from './inspection-order.entity';

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  fileName: string;

  @Column()
  fileType: string;

  @Column({ type: 'text' })
  fileUrl: string;

  @Column({
    type: 'simple-enum',
    enum: SourceModule,
  })
  sourceModule: SourceModule;

  @Column({ nullable: true })
  uploadedBy: string;

  @ManyToOne(() => InspectionOrder, (order) => order.attachments)
  @JoinColumn({ name: 'inspectionOrderId' })
  inspectionOrder: InspectionOrder;

  @Column()
  inspectionOrderId: string;

  @CreateDateColumn()
  createdAt: Date;
}
