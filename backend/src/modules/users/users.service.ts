import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { UserRole } from '../../common/enums/role.enum';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  async findAll(role?: UserRole) {
    const where: any = {};
    if (role) {
      where.role = role;
    }
    const users = await this.userRepository.find({ where });
    return users.map((u) => ({
      id: u.id,
      username: u.username,
      realName: u.realName,
      role: u.role,
      dept: u.dept,
      phone: u.phone,
      createdAt: u.createdAt,
    }));
  }

  async findById(id: number) {
    return this.userRepository.findOne({ where: { id } });
  }
}
