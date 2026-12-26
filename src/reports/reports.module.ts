import { Module } from '@nestjs/common';
import { CareLinksModule } from '../care-links/care-links.module.js';
import { RecordsModule } from '../records/records.module.js';
import { UsersModule } from '../users/users.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [UsersModule, CareLinksModule, RecordsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
