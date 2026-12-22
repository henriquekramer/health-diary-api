import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from '../users/user.schema.js';

/** Quem está logado, segundo o token. */
export type AuthUser = { id: string; role: Role };

/** Requisição depois de passar pelo guard, que preenche o `user`. */
export type AuthRequest = Request & { user: AuthUser };

/** Entrega ao método do controller o usuário logado. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<AuthRequest>().user,
);
