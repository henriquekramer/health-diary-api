import { SetMetadata } from '@nestjs/common';

export const CAREGIVER_CAN_READ = 'caregiverCanRead';

/** Abre a rota ao cuidador com vínculo aceito. Sem esta marcação, só o próprio paciente entra. */
export function CaregiverCanRead(): MethodDecorator {
  return SetMetadata(CAREGIVER_CAN_READ, true);
}
