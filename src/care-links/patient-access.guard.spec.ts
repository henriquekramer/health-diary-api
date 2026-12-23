import { type ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from '../auth/current-user.decorator.js';
import type { CareLinksService } from './care-links.service.js';
import { CaregiverCanRead } from './caregiver-can-read.decorator.js';
import { PatientAccessGuard } from './patient-access.guard.js';

class ProbeController {
  @CaregiverCanRead()
  marked() {}

  unmarked() {}
}

const patient: AuthUser = { id: 'ana', role: 'patient' };
const caregiver: AuthUser = { id: 'carla', role: 'caregiver' };

function requestFrom(user: AuthUser, method: 'marked' | 'unmarked'): ExecutionContext {
  return {
    getHandler: () => ProbeController.prototype[method],
    switchToHttp: () => ({ getRequest: () => ({ user, params: { patientId: 'ana' } }) }),
  } as unknown as ExecutionContext;
}

describe('PatientAccessGuard', () => {
  function guardWith({ linked }: { linked: boolean }) {
    const careLinks = { hasAccess: async () => linked } as unknown as CareLinksService;
    return new PatientAccessGuard(new Reflector(), careLinks);
  }

  it('fecha por padrão ao cuidador com vínculo a rota sem marcação', async () => {
    const guard = guardWith({ linked: true });

    await expect(guard.canActivate(requestFrom(caregiver, 'unmarked'))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(guard.canActivate(requestFrom(caregiver, 'marked'))).resolves.toBe(true);
  });

  it('esconde o paciente do cuidador sem vínculo, com ou sem marcação', async () => {
    const guard = guardWith({ linked: false });

    for (const method of ['marked', 'unmarked'] as const) {
      await expect(guard.canActivate(requestFrom(caregiver, method))).rejects.toThrow(
        NotFoundException,
      );
    }
  });

  it('deixa o próprio paciente entrar em qualquer rota', async () => {
    const guard = guardWith({ linked: false });

    for (const method of ['marked', 'unmarked'] as const) {
      await expect(guard.canActivate(requestFrom(patient, method))).resolves.toBe(true);
    }
  });
});
