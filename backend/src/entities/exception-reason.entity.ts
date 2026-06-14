import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum ExceptionType {
  MATERIAL = 'MATERIAL',
  TIME = 'TIME',
  QUALITY = 'QUALITY',
  OTHER = 'OTHER',
}

@Entity('exception_reasons')
export class ExceptionReason {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  recordId: number;

  @Column({
    type: 'simple-enum',
    enum: ExceptionType,
  })
  type: ExceptionType;

  @Column('text')
  reason: string;

  @Column()
  operatorId: number;

  @CreateDateColumn()
  createdAt: Date;
}
