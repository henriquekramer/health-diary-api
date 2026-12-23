import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module.js';
import { CareLink, CareLinkSchema } from './care-link.schema.js';
import { CareLinksController } from './care-links.controller.js';
import { CareLinksService } from './care-links.service.js';

@Module({
  imports: [
    UsersModule,
    MongooseModule.forFeature([{ name: CareLink.name, schema: CareLinkSchema }]),
  ],
  controllers: [CareLinksController],
  providers: [CareLinksService],
  exports: [CareLinksService],
})
export class CareLinksModule {}
