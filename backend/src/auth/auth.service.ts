import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole, UserTitle } from '../entities/user.entity';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private jwtService: JwtService,
  ) {}

  private async seedDemoUsers() {
    const demoUsers = [
      { username: 'registrar', password: '123456', name: '张登记', role: UserRole.WAREHOUSE_KEEPER, title: UserTitle.REGISTRAR },
      { username: 'auditor', password: '123456', name: '李主管', role: UserRole.TEMPERATURE_SUPERVISOR, title: UserTitle.AUDITOR },
      { username: 'reviewer', password: '123456', name: '王经理', role: UserRole.WAREHOUSE_MANAGER, title: UserTitle.REVIEWER },
    ];

    for (const demo of demoUsers) {
      const existing = await this.usersRepository.findOne({ where: { username: demo.username } });
      if (!existing) {
        const user = this.usersRepository.create(demo);
        await this.usersRepository.save(user);
      }
    }
  }

  async login(loginDto: LoginDto) {
    await this.seedDemoUsers();

    const { username, password } = loginDto;
    const user = await this.usersRepository.findOne({ where: { username } });

    if (!user || user.password !== password) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    if (!user.active) {
      throw new UnauthorizedException('账号已被禁用');
    }

    const payload = { sub: user.id, username: user.username, role: user.role };
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        title: user.title,
      },
    };
  }
}
