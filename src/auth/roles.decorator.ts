import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../users/user.schema.js';
import type { AuthRequest } from './current-user.decorator.js';

const REQUIRED_ROLE = 'requiredRole';

@Injectable()
class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.get<Role>(REQUIRED_ROLE, context.getHandler());
    const { user } = context.switchToHttp().getRequest<AuthRequest>();

    if (user.role !== required) throw new ForbiddenException();
    return true;
  }
}

/** Só deixa entrar quem tem este papel. Já liga o guard, para a marcação nunca ficar sem efeito. */
export function Roles(role: Role): MethodDecorator {
  return applyDecorators(SetMetadata(REQUIRED_ROLE, role), UseGuards(RolesGuard));
}
