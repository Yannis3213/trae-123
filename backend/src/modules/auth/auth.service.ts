import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../../database/entities/user.entity';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {}

  async login(loginDto: LoginDto) {
    const user = await this.usersRepository.findOne({
      where: { username: loginDto.username },
    });

    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    if (user.password !== loginDto.password) {
      throw new UnauthorizedException('密码错误');
    }

    if (loginDto.role && user.role !== loginDto.role) {
      throw new UnauthorizedException('该用户不具备指定角色权限');
    }

    const { password, ...result } = user;
    return {
      message: '登录成功',
      user: result,
    };
  }

  async loginByRole(role: UserRole) {
    const user = await this.usersRepository.findOne({
      where: { role },
    });

    if (!user) {
      throw new NotFoundException(`找不到角色为 ${role} 的用户，请先初始化数据`);
    }

    const { password, ...result } = user;
    return {
      message: '角色切换登录成功',
      user: result,
    };
  }

  async getCurrentUser(userId: number) {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const { password, ...result } = user;
    return result;
  }
}
