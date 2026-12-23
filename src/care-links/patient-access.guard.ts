import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthRequest } from '../auth/current-user.decorator.js';
import { CareLinksService } from './care-links.service.js';
import { CAREGIVER_CAN_READ } from './caregiver-can-read.decorator.js';

/**
 * Quem acessa as rotas com `:patientId`: o próprio paciente e, nas marcadas com `@CaregiverCanRead()`,
 * o cuidador com vínculo aceito. Os demais recebem o mesmo 404, exista o paciente ou não, para a
 * resposta não revelar quem tem conta.
 */
@Injectable()
export class PatientAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly careLinks: CareLinksService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user, params } = context.switchToHttp().getRequest<AuthRequest>();
    const patientId = String(params.patientId);

    if (user.role === 'patient' && user.id === patientId) return true;

    const isLinkedCaregiver =
      user.role === 'caregiver' && (await this.careLinks.hasAccess(patientId, user.id));
    if (!isLinkedCaregiver) throw new NotFoundException('Paciente não encontrado.');

    if (!this.reflector.get<boolean>(CAREGIVER_CAN_READ, context.getHandler())) {
      throw new ForbiddenException('Cuidadores só podem ler os registros.');
    }
    return true;
  }
}
