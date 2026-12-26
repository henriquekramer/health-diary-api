import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { CareLinksService } from '../care-links/care-links.service.js';
import { outOfTarget } from '../records/out-of-target.js';
import type { RecordCreatedEvent } from '../records/record.events.js';
import { type AnyRecord, HealthRecord } from '../records/record.schema.js';
import { UsersService } from '../users/users.service.js';
import type { ListNotificationsQueryDto } from './dto/list-notifications.dto.js';
import { Notification, type NotificationDocument } from './notification.schema.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<Notification>,
    @InjectModel(HealthRecord.name) private readonly recordModel: Model<AnyRecord>,
    private readonly users: UsersService,
    private readonly careLinks: CareLinksService,
  ) {}

  /** Avisa o paciente e os cuidadores se o registro está fora das metas que ele tem agora. */
  async notifyIfOutOfTarget({ recordId, patientId, type }: RecordCreatedEvent): Promise<void> {
    const { targets } = await this.users.getById(patientId);

    // Quem compara é o banco, com a mesma condição do relatório. Todo paciente tem metas.
    const isOut = await this.recordModel.exists({ _id: recordId, $or: outOfTarget(targets!) });
    if (!isOut) return;

    const recipients = [patientId, ...(await this.careLinks.caregiverIdsOf(patientId))];
    await this.notificationModel.insertMany(
      recipients.map((userId) => ({ userId, patientId, recordId, recordType: type })),
    );
  }

  /** Uma página dos avisos de quem está logado e quantos são ao todo com o mesmo filtro. */
  async list(
    user: AuthUser,
    { status, page, limit }: ListNotificationsQueryDto,
  ): Promise<{ notifications: NotificationDocument[]; total: number }> {
    const filter = {
      ...(await this.visibleTo(user)),
      // O `readAt` não existe até a leitura, e no MongoDB `null` também encontra campo ausente.
      ...(status && { readAt: status === 'read' ? { $ne: null } : null }),
    };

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

  /** Marca como lido. Repetir não muda nada: vale a data da primeira leitura. */
  async markAsRead(user: AuthUser, id: string): Promise<NotificationDocument> {
    const notification = await this.notificationModel
      .findOneAndUpdate(
        { _id: id, ...(await this.visibleTo(user)) },
        // O `$min` só grava se o campo não existe ou se a data nova é menor que a gravada.
        { $min: { readAt: new Date() } },
        { returnDocument: 'after' },
      )
      .populate('patient', 'name');
    if (!notification) throw new NotFoundException('Aviso não encontrado.');
    return notification;
  }

  /** Apaga os avisos de um registro, de todas as pessoas. */
  async removeByRecord(recordId: string): Promise<void> {
    await this.notificationModel.deleteMany({ recordId });
  }

  /**
   * Os avisos que a pessoa pode ver. Para o cuidador, só os de quem ele acompanha agora: a consulta ao
   * vínculo é feita a cada vez, e por isso a revogação vale já na requisição seguinte.
   */
  private async visibleTo({ id, role }: AuthUser) {
    if (role === 'patient') return { userId: id };
    return { userId: id, patientId: { $in: await this.careLinks.patientIdsOf(id) } };
  }
}
