import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { User } from '../../entities/user.entity';
import { LoginDto, SwitchRoleDto } from './auth.dto';
import { JWT_SECRET } from '../../guards/jwt-auth.guard';
import { UserRole } from '../../common/enums/role.enum';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  async login(loginDto: LoginDto) {
    const { username, password } = loginDto;

    const user = await this.userRepository.findOne({ where: { username } });
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    const accessToken = jwt.sign(
      {
        userId: user.id,
        username: user.username,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: '24h' },
    );

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        realName: user.realName,
        role: user.role,
        dept: user.dept,
        phone: user.phone,
      },
    };
  }

  async getProfile(userId: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }
    return {
      id: user.id,
      username: user.username,
      realName: user.realName,
      role: user.role,
      dept: user.dept,
      phone: user.phone,
      createdAt: user.createdAt,
    };
  }

  async switchRole(userId: number, switchRoleDto: SwitchRoleDto) {
    const { targetRole } = switchRoleDto;
    const validRoles = [
      UserRole.WINDOW_CLERK,
      UserRole.APPROVAL_OFFICER,
      UserRole.HALL_MANAGER,
    ];

    if (!validRoles.includes(targetRole)) {
      throw new BadRequestException('无效的目标角色');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    user.role = targetRole;
    await this.userRepository.save(user);

    const accessToken = jwt.sign(
      {
        userId: user.id,
        username: user.username,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: '24h' },
    );

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        realName: user.realName,
        role: user.role,
        dept: user.dept,
        phone: user.phone,
      },
    };
  }
}
