import { Controller, Post, Body, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { UserRole } from '../../database/entities/user.entity';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: '用户名密码登录' })
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('login/role/:role')
  @ApiOperation({ summary: '按角色快速切换登录（便于开发调试）' })
  loginByRole(@Param('role') role: UserRole) {
    return this.authService.loginByRole(role);
  }

  @Get('user/:id')
  @ApiOperation({ summary: '获取当前用户信息' })
  getCurrentUser(@Param('id', ParseIntPipe) id: number) {
    return this.authService.getCurrentUser(id);
  }
}
