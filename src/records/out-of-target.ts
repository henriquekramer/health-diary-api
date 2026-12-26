import type { Targets } from '../users/user.schema.js';

/**
 * Condições do MongoDB para usar em `$or`: cada item é um jeito de estar fora da meta. Só na pressão
 * alta o próprio limite já conta. A regra é uma só para os relatórios e os avisos.
 */
export function outOfTarget(targets: Targets): Record<string, unknown>[] {
  return [
    { type: 'blood-pressure', systolic: { $lt: targets.lowSystolic } },
    { type: 'blood-pressure', systolic: { $gte: targets.highSystolic } },
    { type: 'blood-pressure', diastolic: { $lt: targets.lowDiastolic } },
    { type: 'blood-pressure', diastolic: { $gte: targets.highDiastolic } },
    { type: 'glucose', value: { $lt: targets.lowGlucose } },
    { type: 'glucose', fasting: true, value: { $gt: targets.highFastingGlucose } },
    { type: 'glucose', fasting: false, value: { $gt: targets.highGlucose } },
  ];
}
