import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ErrorReporter } from '../observability/error-reporter.js';
import {
  RECORD_CREATED,
  RECORD_REMOVED,
  type RecordCreatedEvent,
  type RecordRemovedEvent,
} from '../records/record.events.js';
import { NotificationsService } from './notifications.service.js';

/** Liga os eventos dos registros aos avisos. Um erro aqui é relatado e não atinge quem emitiu. */
@Injectable()
export class NotificationsListener {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly errors: ErrorReporter,
  ) {}

  @OnEvent(RECORD_CREATED)
  onRecordCreated(event: RecordCreatedEvent): Promise<void> {
    return this.reportFailure(this.notifications.notifyIfOutOfTarget(event));
  }

  @OnEvent(RECORD_REMOVED)
  onRecordRemoved({ recordId }: RecordRemovedEvent): Promise<void> {
    return this.reportFailure(this.notifications.removeByRecord(recordId));
  }

  // Sem isto, o pacote de eventos só gravaria no log, e a falha não chegaria ao Sentry.
  private async reportFailure(work: Promise<void>): Promise<void> {
    try {
      await work;
    } catch (error) {
      this.errors.report(error);
    }
  }
}
