import { IsString, IsNotEmpty, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'agent_zhang' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(6)
  password: string;
}

export class JwtPayload {
  sub: string;
  username: string;
  role: string;
  displayName: string;
}

export class LoginResponse {
  @ApiProperty()
  accessToken: string;
  @ApiProperty()
  user: {
    id: string;
    username: string;
    displayName: string;
    role: string;
  };
}
