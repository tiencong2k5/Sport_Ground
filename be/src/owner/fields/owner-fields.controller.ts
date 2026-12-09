import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { CreateOwnerFieldDto, UpdateOwnerFieldDto } from './owner-field.dto';
import { OwnerFieldsService } from './owner-fields.service';
import { UploadedFieldImage } from './cloudinary.service';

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
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024 } }))
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Body() input: CreateOwnerFieldDto,
    @UploadedFile() image?: UploadedFieldImage,
  ) {
    if (!image) throw new BadRequestException('Cần đính kèm ảnh sân');
    return this.fields.create(user.userId, venueId, input, image);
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
