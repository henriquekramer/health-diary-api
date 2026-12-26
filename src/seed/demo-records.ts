import { addDays } from '../lib/days.js';
import type { NewRecord } from '../records/records.service.js';

const DAYS = 60;
const SYMPTOMS = ['Dor de cabeça', 'Tontura ao levantar', 'Cansaço'];

/**
 * Os registros dos 60 dias que terminam na véspera de `today`, para nenhum cair no futuro. Os valores
 * dependem só do dia, sem sorteio: rodar de novo dá o mesmo resultado.
 */
export function demoRecords(today: string): NewRecord[] {
  return Array.from({ length: DAYS }, (_, index) =>
    recordsOfDay(addDays(today, -index - 1), index),
  ).flat();
}

/** `index` é quantos dias antes da véspera: 0 é a véspera. O resto da divisão espalha os casos especiais. */
function recordsOfDay(day: string, index: number): NewRecord[] {
  // Ana mora em São Paulo.
  const at = (time: string) => `${day}T${time}:00-03:00`;

  const records: NewRecord[] = [
    { type: 'glucose', occurredAt: at('07:00'), fasting: true, value: fastingGlucose(index) },
    { type: 'blood-pressure', occurredAt: at('08:00'), ...bloodPressure(index) },
    {
      type: 'dose',
      occurredAt: at('08:30'),
      medicationName: 'Losartana 50 mg',
      status: index % 9 === 4 ? 'skipped' : 'taken',
    },
    {
      type: 'dose',
      occurredAt: at('20:00'),
      medicationName: 'Metformina 850 mg',
      status: index % 7 === 3 ? 'skipped' : 'taken',
    },
  ];

  if (index % 2 === 0) {
    records.push({
      type: 'glucose',
      occurredAt: at('14:00'),
      fasting: false,
      value: index % 10 === 6 ? 195 : 130 + ((index * 11) % 40),
    });
  }
  if (index % 7 === 0) {
    // De 78 kg até 76 kg: perde peso aos poucos.
    records.push({
      type: 'weight',
      occurredAt: at('07:30'),
      value: 76 + Math.floor(index / 3) / 10,
    });
  }
  if (index % 8 === 2) {
    records.push({
      type: 'symptom',
      occurredAt: at('18:00'),
      description: SYMPTOMS[index % SYMPTOMS.length],
      intensity: 2 + (index % 5),
    });
  }
  return records;
}

function bloodPressure(index: number): { systolic: number; diastolic: number } {
  if (index % 10 === 5) return { systolic: 148, diastolic: 94 };
  if (index % 20 === 12) return { systolic: 86, diastolic: 56 };
  return { systolic: 118 + ((index * 7) % 17), diastolic: 74 + ((index * 5) % 11) };
}

function fastingGlucose(index: number): number {
  if (index % 12 === 8) return 142;
  if (index % 25 === 15) return 64;
  return 92 + ((index * 5) % 25);
}
