import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
} from 'typeorm';

@Entity('rooms')
export class Room {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  roomNo: string;

  @Column()
  building: string;

  @Column()
  floor: string;

  @Column()
  roomType: string;

  @Column()
  status: string;

  @Column('decimal', { precision: 10, scale: 2 })
  monthlyRent: number;
}
