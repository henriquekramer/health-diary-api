import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RECORD_CREATED, type RecordCreatedEvent } from '../records/record.events.js';
import { NotificationsService } from './notifications.service.js';

/** Liga os eventos dos registros aos avisos. Um erro aqui vai para o log e não atinge quem emitiu. */
@Injectable()
export class NotificationsListener {
  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent(RECORD_CREATED)
  onRecordCreated(event: RecordCreatedEvent): Promise<void> {
    return this.notifications.notifyIfOutOfTarget(event);
  }
}
