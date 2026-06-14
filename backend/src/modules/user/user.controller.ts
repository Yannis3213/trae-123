import { Controller, Get } from '@nestjs/common';
import { UserService } from './user.service';
import { Roles } from '../../common';
import { UserRole } from '../../entities';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @Roles(UserRole.DIRECTOR, UserRole.AGRONOMIST)
  findAll() {
    return this.userService.findAll();
  }
}
