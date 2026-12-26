import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/current-user.decorator.js';
import { IdParamsDto } from '../lib/id-params.dto.js';
import { ListNotificationsQueryDto } from './dto/list-notifications.dto.js';
import { NotificationDto, NotificationPageDto, toNotificationDto } from './dto/notification.dto.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<NotificationPageDto> {
    const { notifications, total } = await this.notifications.list(user, query);
    return {
      notifications: notifications.map(toNotificationDto),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  @Post(':id/read')
  @HttpCode(200)
  async markAsRead(
    @CurrentUser() user: AuthUser,
    @Param() { id }: IdParamsDto,
  ): Promise<NotificationDto> {
    return toNotificationDto(await this.notifications.markAsRead(user, id));
  }
}
