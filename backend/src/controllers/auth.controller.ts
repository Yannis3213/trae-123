import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { CertificateService } from '../services/certificate.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly service: CertificateService) {}

  @Post('login')
  async login(@Body() body: { username: string; password: string }) {
    const user = await this.service.login(body.username, body.password);
    return {
      code: 200,
      message: '登录成功',
      data: {
        id: user.id,
        username: user.username,
        realName: user.realName,
        role: user.role,
      },
    };
  }

  @Get('users')
  async getUsers() {
    const users = await this.service.getUsers();
    return {
      code: 200,
      message: '用户列表获取成功',
      data: users.map((u) => ({
        id: u.id,
        username: u.username,
        realName: u.realName,
        role: u.role,
      })),
    };
  }
}
