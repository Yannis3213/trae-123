import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Room } from '../entities/room.entity';

@Injectable()
export class RoomService {
  constructor(
    @InjectRepository(Room)
    private roomRepository: Repository<Room>,
  ) {}

  async findAll(): Promise<Room[]> {
    return this.roomRepository.find();
  }

  async findByRoomNo(roomNo: string): Promise<Room | undefined> {
    return this.roomRepository.findOne({ where: { roomNo } });
  }

  async create(roomData: {
    roomNo: string;
    building: string;
    floor: string;
    roomType: string;
    status: string;
    monthlyRent: number;
  }): Promise<Room> {
    const existing = await this.findByRoomNo(roomData.roomNo);
    if (existing) {
      return existing;
    }
    const room = this.roomRepository.create(roomData);
    return this.roomRepository.save(room);
  }

  async updateStatus(roomNo: string, status: string): Promise<Room | null> {
    const room = await this.findByRoomNo(roomNo);
    if (!room) return null;
    room.status = status;
    return this.roomRepository.save(room);
  }
}
