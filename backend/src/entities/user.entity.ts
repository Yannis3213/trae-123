import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { InspectionOrder } from './inspection-order.entity';

export enum UserRole {
  WAREHOUSE_KEEPER = 'warehouse_keeper',
  TEMPERATURE_SUPERVISOR = 'temperature_supervisor',
  WAREHOUSE_MANAGER = 'warehouse_manager',
}

export enum UserTitle {
  REGISTRAR = '温控巡检登记员',
  AUDITOR = '温控巡检审核主管',
  REVIEWER = '冷链物流仓复核负责人',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  password: string;

  @Column()
  name: string;

  @Column({
    type: 'simple-enum',
    enum: UserRole,
  })
  role: UserRole;

  @Column({
    type: 'simple-enum',
    enum: UserTitle,
  })
  title: UserTitle;

  @Column({ default: true })
  active: boolean;

  @OneToMany(() => InspectionOrder, (order) => order.createdBy)
  createdOrders: InspectionOrder[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
