import { Controller, Post, Get, Body, HttpCode, Headers, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthGuard } from './auth.guard.js';
import { type AuthUser } from '../shared/types.js';
import { toCamelCase } from '../shared/transform.js';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  login(
    @Body() body: { username: string; password: string },
  ): { token: string; user: any } | { message: string } {
    const result = this.authService.login(body.username, body.password);
    if (!result) return { message: 'Invalid credentials' };
    return { token: result.token, user: toCamelCase({ id: result.id, username: result.username, name: result.name, role: result.role }) };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Body() body: { token: string }): { message: string } {
    this.authService.logout(body.token);
    return { message: 'Logged out' };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Headers('authorization') auth: string): any | { message: string } {
    const token = auth?.replace('Bearer ', '');
    if (!token) return { message: 'Invalid token' };
    const user = this.authService.validateToken(token);
    if (!user) return { message: 'Invalid token' };
    return toCamelCase(user);
  }
}
