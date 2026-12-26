import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CareLinksModule } from '../care-links/care-links.module.js';
import { RecordsModule } from '../records/records.module.js';
import { UsersModule } from '../users/users.module.js';
import { Notification, NotificationSchema } from './notification.schema.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsListener } from './notifications.listener.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [
    UsersModule,
    CareLinksModule,
    // Pelo model de registros. O caminho contrário não existe: registros só emitem eventos.
    RecordsModule,
    MongooseModule.forFeature([{ name: Notification.name, schema: NotificationSchema }]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsListener],
})
export class NotificationsModule {}
