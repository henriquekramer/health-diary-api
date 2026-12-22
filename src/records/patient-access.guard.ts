import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthRequest } from '../auth/current-user.decorator.js';

/**
 * Só o próprio paciente acessa as rotas com `:patientId`. Os demais recebem o mesmo 404, exista o
 * paciente ou não, para a resposta não revelar quem tem conta.
 */
@Injectable()
export class PatientAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, params } = context.switchToHttp().getRequest<AuthRequest>();

    if (user.role !== 'patient' || user.id !== params.patientId) {
      throw new NotFoundException('Paciente não encontrado.');
    }
    return true;
  }
}
