import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { TokenPayload } from './auth.service.js';
import type { AuthRequest } from './current-user.decorator.js';
import { IS_PUBLIC } from './public.decorator.js';

/** Roda antes de toda rota: exige um token válido, a não ser que ela seja `@Public()`. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get<boolean>(IS_PUBLIC, context.getHandler())) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const { sub, role } = await this.verify(request.headers.authorization);
    request.user = { id: sub, role };

    return true;
  }

  private async verify(authorization = ''): Promise<TokenPayload> {
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();

    try {
      return await this.jwt.verifyAsync<TokenPayload>(token);
    } catch {
      // Adulterado, expirado ou malformado: quem chama não precisa saber qual.
      throw new UnauthorizedException();
    }
  }
}
