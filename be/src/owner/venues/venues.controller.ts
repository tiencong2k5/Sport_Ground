import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import {
  CreateVenueDto,
  SetOperatingHoursDto,
  UpdateVenueDto,
} from './venue.dto';
import { VenuesService } from './venues.service';
import { UploadedFieldImage } from '../fields/cloudinary.service';

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner/venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.venues.findMine(user.userId);
  }

  @Post()
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024 } }))
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateVenueDto, @UploadedFile() image?: UploadedFieldImage) {
    if (!image) throw new BadRequestException('Cần đính kèm ảnh cơ sở');
    return this.venues.create(user.userId, input, image);
  }

  @Get(':venueId')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
  ) {
    return this.venues.findOne(user.userId, venueId);
  }

  @Patch(':venueId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Body() input: UpdateVenueDto,
  ) {
    return this.venues.update(user.userId, venueId, input);
  }

  @Delete(':venueId')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
  ) {
    return this.venues.remove(user.userId, venueId);
  }

  /** Cấu hình giờ mở/đóng cửa cho cả 7 ngày trong tuần. */
  @Put(':venueId/hours')
  setHours(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Body() input: SetOperatingHoursDto,
  ) {
    return this.venues.setHours(user.userId, venueId, input);
  }
}
