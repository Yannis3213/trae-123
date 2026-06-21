import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity';
import { LoginDto, LoginResponse, JwtPayload } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    private jwtService: JwtService,
  ) {}

  async validateUser(username: string, password: string): Promise<User | null> {
    const qb = this.userRepo.createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.username = :username', { username });
    const user = await qb.getOne();
    if (!user || !user.active) return null;
    const ok = await bcrypt.compare(password, user.passwordHash);
    return ok ? user : null;
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.validateUser(dto.username, dto.password);
    if (!user) throw new UnauthorizedException('账号或密码错误');
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      displayName: user.displayName,
    };
    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
    };
  }

  async listUsers(): Promise<Omit<User, 'passwordHash'>[]> {
    return this.userRepo.find({ order: { createdAt: 'ASC' } }) as unknown as Omit<User, 'passwordHash'>[];
  }

  async listByRole(role: string): Promise<Omit<User, 'passwordHash'>[]> {
    return this.userRepo.find({ where: { role: role as any, active: true }, order: { createdAt: 'ASC' } }) as unknown as Omit<User, 'passwordHash'>[];
  }

  findById(id: string) {
    return this.userRepo.findOne({ where: { id } });
  }
}
