import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { IdParamsDto } from '../lib/id-params.dto.js';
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

  @Roles('caregiver')
  @Post(':id/accept')
  @HttpCode(200)
  async accept(@CurrentUser() user: AuthUser, @Param() { id }: IdParamsDto): Promise<CareLinkDto> {
    return toCareLinkDto(await this.careLinks.answer(user, id, 'accepted'));
  }

  @Roles('caregiver')
  @Post(':id/decline')
  @HttpCode(200)
  async decline(@CurrentUser() user: AuthUser, @Param() { id }: IdParamsDto): Promise<CareLinkDto> {
    return toCareLinkDto(await this.careLinks.answer(user, id, 'declined'));
  }

  @Roles('patient')
  @Post(':id/revoke')
  @HttpCode(200)
  async revoke(@CurrentUser() user: AuthUser, @Param() { id }: IdParamsDto): Promise<CareLinkDto> {
    return toCareLinkDto(await this.careLinks.revoke(user.id, id));
  }
}
