import { IsString, IsNotEmpty, IsEnum } from 'class-validator';
import { UserRole } from '../../common/enums/role.enum';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  username: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class SwitchRoleDto {
  @IsEnum(UserRole)
  @IsNotEmpty()
  targetRole: UserRole;
}
