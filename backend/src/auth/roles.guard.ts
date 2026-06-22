import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { UserRole, ExceptionType } from '../constants/enums';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles) {
      return true;
    }
    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      throw new HttpException(
        {
          code: 401,
          message: '未登录',
          exceptionType: ExceptionType.PERMISSION,
        },
        HttpStatus.UNAUTHORIZED,
      );
    }
    const hasRole = requiredRoles.some((role) => user.role === role);
    if (!hasRole) {
      throw new HttpException(
        {
          code: 403,
          message: '当前角色无权执行此操作',
          exceptionType: ExceptionType.PERMISSION,
        },
        HttpStatus.FORBIDDEN,
      );
    }
    return true;
  }
}
