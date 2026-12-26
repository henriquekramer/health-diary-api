import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { AuthUser } from '../auth/current-user.decorator.js';
import type { PageQueryDto } from '../lib/page-query.dto.js';
import { outOfTarget } from '../records/out-of-target.js';
import type { RecordCreatedEvent } from '../records/record.events.js';
import { type AnyRecord, HealthRecord } from '../records/record.schema.js';
import { UsersService } from '../users/users.service.js';
import { Notification, type NotificationDocument } from './notification.schema.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<Notification>,
    @InjectModel(HealthRecord.name) private readonly recordModel: Model<AnyRecord>,
    private readonly users: UsersService,
  ) {}

  /** Avisa o paciente se o registro está fora das metas que ele tem agora. */
  async notifyIfOutOfTarget({ recordId, patientId, type }: RecordCreatedEvent): Promise<void> {
    const { targets } = await this.users.getById(patientId);

    // Quem compara é o banco, com a mesma condição do relatório. Todo paciente tem metas.
    const isOut = await this.recordModel.exists({ _id: recordId, $or: outOfTarget(targets!) });
    if (!isOut) return;

    await this.notificationModel.create({
      userId: patientId,
      patientId,
      recordId,
      recordType: type,
    });
  }

  /** Uma página dos avisos de quem está logado e quantos são ao todo. */
  async list(
    user: AuthUser,
    { page, limit }: PageQueryDto,
  ): Promise<{ notifications: NotificationDocument[]; total: number }> {
    const filter = { userId: user.id };

    const [notifications, total] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('patient', 'name'),
      this.notificationModel.countDocuments(filter),
    ]);
    return { notifications, total };
  }
}
