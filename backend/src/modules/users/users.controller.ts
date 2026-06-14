import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { UserRole } from '../../common/enums/role.enum';
import { IsEnum, IsOptional } from 'class-validator';

class QueryUsersDto {
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async findAll(@Query() query: QueryUsersDto) {
    return this.usersService.findAll(query.role);
  }
}
