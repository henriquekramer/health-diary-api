import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';
import { resolvePeriod, withinDays } from '../lib/days.js';
import type { PeriodQueryDto } from '../lib/period-query.dto.js';
import { round } from '../lib/round.js';
import { type AnyRecord, HealthRecord } from '../records/record.schema.js';
import { UsersService } from '../users/users.service.js';
import type { AdherenceDto } from './dto/report.dto.js';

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
      {
        $match: {
          // O `aggregate` não converte o id como o `find`: com texto, viria vazio e sem erro.
          patientId: new Types.ObjectId(patientId),
          type: 'dose',
          $expr: withinDays(period, timezone),
        },
      },
      {
        $group: {
          _id: null,
          taken: { $sum: { $cond: [{ $eq: ['$status', 'taken'] }, 1, 0] } },
          skipped: { $sum: { $cond: [{ $eq: ['$status', 'skipped'] }, 1, 0] } },
        },
      },
    ]);
    // Sem nenhuma dose, não há grupo.
    if (!totals) return { ...period, taken: 0, skipped: 0, percentage: null };

    const { taken, skipped } = totals;
    return { ...period, taken, skipped, percentage: round((taken / (taken + skipped)) * 100) };
  }
}
