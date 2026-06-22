import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UserService } from '../user/user.service';
import { LoginDto } from '../dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto) {
    const user = await this.userService.findByUsername(loginDto.username);
    if (!user) {
      throw new HttpException(
        {
          code: 1,
          message: '用户名或密码错误',
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new HttpException(
        {
          code: 1,
          message: '用户名或密码错误',
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    const payload = {
      userId: user.id,
      username: user.username,
      role: user.role,
      realName: user.realName,
      storeName: user.storeName,
    };

    const token = this.jwtService.sign(payload);

    return {
      token,
      userInfo: {
        id: user.id,
        username: user.username,
        realName: user.realName,
        role: user.role,
        storeName: user.storeName,
      },
    };
  }
}
