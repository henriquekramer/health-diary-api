import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { Public } from './public.decorator.js';

class ProbeController {
  @Public()
  open() {}

  closed() {}
}

function requestWithoutToken(method: 'open' | 'closed'): ExecutionContext {
  return {
    getHandler: () => ProbeController.prototype[method],
    getClass: () => ProbeController,
    switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard(new Reflector(), new JwtService());

  it('deixa passar sem token a rota marcada com @Public()', async () => {
    await expect(guard.canActivate(requestWithoutToken('open'))).resolves.toBe(true);
  });

  it('fecha por padrão a rota sem marcação', async () => {
    await expect(guard.canActivate(requestWithoutToken('closed'))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
