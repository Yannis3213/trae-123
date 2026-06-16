import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    let role: string | undefined =
      request.headers['x-user-role'] || request.query?.role;

    if (role) {
      try {
        role = decodeURIComponent(role);
      } catch {
        // keep original value
      }
    }

    if (!role || !requiredRoles.includes(role)) {
      this.logger.warn(
        `Access denied: role='${role}', required=[${requiredRoles.join(',')}]`,
      );
      throw new ForbiddenException('您没有权限执行此操作');
    }

    return true;
  }
}
