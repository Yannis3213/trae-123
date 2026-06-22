import { Controller, Get, UseGuards, Req } from '@nestjs/common';
import { UserService } from './user.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('profile')
  async getProfile(@Req() req: any) {
    const user = await this.userService.findById(req.user.userId);
    const { password, ...rest } = user;
    return {
      code: 0,
      message: 'success',
      data: rest,
    };
  }

  @Get()
  async findAll() {
    const users = await this.userService.findAll();
    return {
      code: 0,
      message: 'success',
      data: users,
    };
  }
}
