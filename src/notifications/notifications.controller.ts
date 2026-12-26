import { Controller, Get, Query } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/current-user.decorator.js';
import { PageQueryDto } from '../lib/page-query.dto.js';
import { NotificationPageDto, toNotificationDto } from './dto/notification.dto.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: PageQueryDto,
  ): Promise<NotificationPageDto> {
    const { notifications, total } = await this.notifications.list(user, query);
    return {
      notifications: notifications.map(toNotificationDto),
      page: query.page,
      limit: query.limit,
      total,
    };
  }
}
