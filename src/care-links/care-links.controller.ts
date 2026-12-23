import { Body, Controller, Get, Post } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { CareLinksService } from './care-links.service.js';
import { CareLinkDto, toCareLinkDto } from './dto/care-link.dto.js';
import { CreateCareLinkDto } from './dto/create-care-link.dto.js';

@Controller('care-links')
export class CareLinksController {
  constructor(private readonly careLinks: CareLinksService) {}

  @Roles('patient')
  @Post()
  async invite(
    @CurrentUser() user: AuthUser,
    @Body() { email }: CreateCareLinkDto,
  ): Promise<CareLinkDto> {
    return toCareLinkDto(await this.careLinks.invite(user.id, email));
  }

  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<CareLinkDto[]> {
    return (await this.careLinks.listFor(user)).map(toCareLinkDto);
  }
}
