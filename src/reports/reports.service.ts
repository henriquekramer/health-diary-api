import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type AccumulatorOperator, type Model, Types } from 'mongoose';
import { type Period, resolvePeriod, withinDays } from '../lib/days.js';
import type { PeriodQueryDto } from '../lib/period-query.dto.js';
import { round } from '../lib/round.js';
import { type AnyRecord, HealthRecord } from '../records/record.schema.js';
import type { Targets } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import type { AverageType, WeeklyAveragesQueryDto } from './dto/report-query.dto.js';
import type {
  AdherenceDto,
  AnyWeekDto,
  AverageDto,
  OutOfRangeDayDto,
  OutOfRangeDto,
  WeeklyAveragesDto,
} from './dto/report.dto.js';

type PressureAverages = { systolic: number; diastolic: number; count: number };

/** O `$avg` devolve nulo quando não havia nada para somar. */
type GlucoseAverages = {
  fasting: number | null;
  fastingCount: number;
  nonFasting: number | null;
  nonFastingCount: number;
};

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(HealthRecord.name) private readonly recordModel: Model<AnyRecord>,
    private readonly users: UsersService,
  ) {}

  /** Quantas das doses registradas foram tomadas, somando todos os remédios. */
  async adherence(patientId: string, query: PeriodQueryDto): Promise<AdherenceDto> {
    const { timezone } = await this.users.getById(patientId);
    const period = resolvePeriod(query, timezone);

    const [totals] = await this.recordModel.aggregate<{ taken: number; skipped: number }>([
      { $match: { ...recordsOf(patientId, period, timezone), type: 'dose' } },
      {
        $group: {
          _id: null,
          taken: countWhere('status', 'taken'),
          skipped: countWhere('status', 'skipped'),
        },
      },
    ]);
    // Sem nenhuma dose, não há grupo.
    if (!totals) return { ...period, taken: 0, skipped: 0, percentage: null };

    const { taken, skipped } = totals;
    return { ...period, taken, skipped, percentage: round((taken / (taken + skipped)) * 100) };
  }

  /** Os dias com pressão ou glicemia fora das metas atuais do paciente. */
  async outOfRange(patientId: string, query: PeriodQueryDto): Promise<OutOfRangeDto> {
    const { timezone, targets } = await this.users.getById(patientId);
    const period = resolvePeriod(query, timezone);

    const days = await this.recordModel.aggregate<OutOfRangeDayDto>([
      {
        $match: {
          ...recordsOf(patientId, period, timezone),
          // Todo paciente tem metas, e o guard só deixa passar id de paciente.
          $or: outOfTarget(targets!),
        },
      },
      {
        $group: {
          _id: dayOf('$occurredAt', timezone),
          bloodPressure: countWhere('type', 'blood-pressure'),
          glucose: countWhere('type', 'glucose'),
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, day: '$_id', bloodPressure: 1, glucose: 1 } },
    ]);
    return { ...period, days };
  }

  /** A média de cada semana com registros do tipo pedido. */
  async weeklyAverages(
    patientId: string,
    { type, from, to }: WeeklyAveragesQueryDto,
  ): Promise<WeeklyAveragesDto> {
    const { timezone } = await this.users.getById(patientId);
    const period = resolvePeriod({ from, to }, timezone);
    const filter = { ...recordsOf(patientId, period, timezone), type };

    return { ...period, type, weeks: await this.weeksOf(type, filter, timezone) };
  }

  /** Cada tipo tem os seus valores, e por isso o seu formato de semana. */
  private async weeksOf(
    type: AverageType,
    filter: object,
    timezone: string,
  ): Promise<AnyWeekDto[]> {
    switch (type) {
      case 'weight': {
        const weeks = await this.groupByWeek<AverageDto>(filter, timezone, {
          average: { $avg: '$value' },
          count: { $sum: 1 },
        });
        return weeks.map(({ _id, average, count }) => ({
          weekStart: _id,
          average: round(average),
          count,
        }));
      }
      case 'blood-pressure': {
        const weeks = await this.groupByWeek<PressureAverages>(filter, timezone, {
          systolic: { $avg: '$systolic' },
          diastolic: { $avg: '$diastolic' },
          count: { $sum: 1 },
        });
        return weeks.map(({ _id, systolic, diastolic, count }) => ({
          weekStart: _id,
          systolic: round(systolic),
          diastolic: round(diastolic),
          count,
        }));
      }
      case 'glucose': {
        const weeks = await this.groupByWeek<GlucoseAverages>(filter, timezone, {
          // O `$avg` ignora os nulos: cada média usa só as medições do seu lado.
          fasting: { $avg: { $cond: ['$fasting', '$value', null] } },
          fastingCount: countWhere('fasting', true),
          nonFasting: { $avg: { $cond: ['$fasting', null, '$value'] } },
          nonFastingCount: countWhere('fasting', false),
        });
        return weeks.map(({ _id, fasting, fastingCount, nonFasting, nonFastingCount }) => ({
          weekStart: _id,
          fasting: toAverageDto(fasting, fastingCount),
          nonFasting: toAverageDto(nonFasting, nonFastingCount),
        }));
      }
    }
  }

  /** Um grupo por semana, com os campos pedidos. O `_id` é a segunda-feira, no fuso do paciente. */
  private groupByWeek<T>(
    filter: object,
    timezone: string,
    fields: Record<string, AccumulatorOperator>,
  ): Promise<(T & { _id: string })[]> {
    const monday = {
      $dateTrunc: { date: '$occurredAt', unit: 'week', startOfWeek: 'monday', timezone },
    };

    return this.recordModel.aggregate<T & { _id: string }>([
      { $match: filter },
      { $group: { _id: dayOf(monday, timezone), ...fields } },
      { $sort: { _id: 1 } },
    ]);
  }
}

/** Os registros do paciente no período: o começo de todo relatório. */
function recordsOf(patientId: string, period: Period, timezone: string) {
  return {
    // O `aggregate` não converte o id como o `find`: com texto, viria vazio e sem erro.
    patientId: new Types.ObjectId(patientId),
    $expr: withinDays(period, timezone),
  };
}

/** O dia de uma data naquele fuso, como `2026-01-10`. */
function dayOf(date: string | object, timezone: string) {
  return { $dateToString: { date, format: '%Y-%m-%d', timezone } };
}

function toAverageDto(average: number | null, count: number): AverageDto | null {
  return average === null ? null : { average: round(average), count };
}

/** Dentro de um `$group`, conta os registros em que o campo tem aquele valor. */
function countWhere(field: string, value: string | boolean) {
  return { $sum: { $cond: [{ $eq: [`$${field}`, value] }, 1, 0] } };
}

/** Cada item é um jeito de estar fora da meta. Só na pressão alta o próprio limite já conta. */
function outOfTarget(targets: Targets) {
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
