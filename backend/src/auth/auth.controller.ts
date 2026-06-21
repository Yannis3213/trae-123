import { Controller, Post, Body, Get, UseGuards, Res } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto, LoginResponse } from './auth.dto';
import { JwtAuthGuard, GetUser } from './auth.guard';
import { JwtPayload } from './auth.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: '登录接口（支持 Cookie 写入）' })
  @ApiOkResponse({ type: LoginResponse })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    res.cookie('krc_token', result.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 12 * 60 * 60 * 1000,
    });
    return result;
  }

  @Post('logout')
  @ApiOperation({ summary: '登出' })
  async logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('krc_token');
    return { message: '已登出' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '获取当前登录用户' })
  me(@GetUser() user: JwtPayload) {
    return user;
  }

  @Get('users')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '用户列表（指派下一处理人时使用）' })
  list() {
    return this.authService.listUsers();
  }
}
