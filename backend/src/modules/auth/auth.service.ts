import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../user/user.entity';
import { RoleDisplayMap } from '../../common/enums/role.enum';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    private jwtService: JwtService,
  ) {}

  async login(username: string, password: string) {
    const user = await this.userRepo.findOne({ where: { username, isActive: true } });
    if (!user) {
      throw new UnauthorizedException('账号不存在或已禁用');
    }
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      throw new UnauthorizedException('密码错误');
    }
    const payload = {
      username: user.username,
      sub: user.id,
      role: user.role,
      realName: user.realName,
    };
    const token = this.jwtService.sign(payload, { expiresIn: '8h' });
    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        realName: user.realName,
        role: user.role,
        roleName: RoleDisplayMap[user.role],
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }
    return {
      id: user.id,
      username: user.username,
      realName: user.realName,
      role: user.role,
      roleName: RoleDisplayMap[user.role],
    };
  }
}
