import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum HarvestStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  PASSED = 'PASSED',
  REVIEWED = 'REVIEWED',
  ARCHIVED = 'ARCHIVED',
  LACK_OF_MATERIAL = 'LACK_OF_MATERIAL',
  OVERDUE = 'OVERDUE',
  RETURNED = 'RETURNED',
}

@Entity('harvest_records')
export class HarvestRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  recordNo: string;

  @Column()
  title: string;

  @Column()
  cropType: string;

  @Column('float')
  quantity: number;

  @Column()
  unit: string;

  @Column()
  harvestDate: string;

  @Column()
  fieldLocation: string;

  @Column({
    type: 'simple-enum',
    enum: HarvestStatus,
    default: HarvestStatus.PENDING,
  })
  status: HarvestStatus;

  @Column({ nullable: true })
  currentHandler: string;

  @Column({ default: 1 })
  version: number;

  @Column()
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'text', nullable: true })
  remark: string;
}
