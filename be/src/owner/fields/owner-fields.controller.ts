import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { CreateOwnerFieldDto, UpdateOwnerFieldDto } from './owner-field.dto';
import { OwnerFieldsService } from './owner-fields.service';

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner')
export class OwnerFieldsController {
  constructor(private readonly fields: OwnerFieldsService) {}

  @Get('venues/:venueId/fields')
  findByVenue(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
  ) {
    return this.fields.findByVenue(user.userId, venueId);
  }

  @Post('venues/:venueId/fields')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Body() input: CreateOwnerFieldDto,
  ) {
    return this.fields.create(user.userId, venueId, input);
  }

  @Get('fields/:fieldId')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.fields.findOne(user.userId, fieldId);
  }

  @Patch('fields/:fieldId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    @Body() input: UpdateOwnerFieldDto,
  ) {
    return this.fields.update(user.userId, fieldId, input);
  }

  @Delete('fields/:fieldId')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.fields.remove(user.userId, fieldId);
  }
}
