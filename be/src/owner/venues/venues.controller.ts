import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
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

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner/venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.venues.findMine(user.userId);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateVenueDto) {
    return this.venues.create(user.userId, input);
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
