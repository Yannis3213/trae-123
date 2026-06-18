import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole, RoleDisplayMap } from '../enums/role.enum';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles) {
      return true;
    }
    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      throw new ForbiddenException('未获取到用户信息');
    }
    const hasRole = requiredRoles.some((role) => user.role === role);
    if (!hasRole) {
      const roleNames = requiredRoles.map((r) => RoleDisplayMap[r]).join('、');
      throw new ForbiddenException(`当前操作仅允许【${roleNames}】角色执行`);
    }
    return true;
  }
}
