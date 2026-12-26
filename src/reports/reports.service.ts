import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';
import { type Period, resolvePeriod, withinDays } from '../lib/days.js';
import type { PeriodQueryDto } from '../lib/period-query.dto.js';
import { round } from '../lib/round.js';
import { type AnyRecord, HealthRecord } from '../records/record.schema.js';
import type { Targets } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import type { AdherenceDto, OutOfRangeDayDto, OutOfRangeDto } from './dto/report.dto.js';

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
          _id: { $dateToString: { date: '$occurredAt', format: '%Y-%m-%d', timezone } },
          bloodPressure: countWhere('type', 'blood-pressure'),
          glucose: countWhere('type', 'glucose'),
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, day: '$_id', bloodPressure: 1, glucose: 1 } },
    ]);
    return { ...period, days };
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

/** Dentro de um `$group`, conta os registros em que o campo tem aquele valor. */
function countWhere(field: string, value: string) {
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
