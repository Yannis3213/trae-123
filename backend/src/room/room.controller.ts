import { Controller, Get, UseGuards } from '@nestjs/common';
import { RoomService } from './room.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('rooms')
@UseGuards(JwtAuthGuard)
export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  @Get()
  async findAll() {
    const rooms = await this.roomService.findAll();
    return {
      code: 0,
      message: 'success',
      data: rooms,
    };
  }
}
