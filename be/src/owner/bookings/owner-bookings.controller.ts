import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import {
  OwnerBookingQueryDto,
  RejectBookingDto,
  ScheduleQueryDto,
  VenueScheduleQueryDto,
} from './owner-booking.dto';
import { OwnerBookingsService } from './owner-bookings.service';

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner')
export class OwnerBookingsController {
  constructor(private readonly bookings: OwnerBookingsService) {}

  @Get('bookings')
  findMine(@CurrentUser() user: AuthenticatedUser, @Query() query: OwnerBookingQueryDto) {
    return this.bookings.findMine(user.userId, query);
  }

  @Patch('bookings/:bookingId/confirm')
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
  ) {
    return this.bookings.confirm(user.userId, bookingId);
  }

  @Patch('bookings/:bookingId/reject')
  reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() input: RejectBookingDto,
  ) {
    return this.bookings.reject(user.userId, bookingId, input.reason);
  }

  @Patch('bookings/:bookingId/complete')
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
  ) {
    return this.bookings.complete(user.userId, bookingId);
  }

  @Get('fields/:fieldId/schedule')
  fieldSchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    @Query() query: ScheduleQueryDto,
  ) {
    return this.bookings.fieldSchedule(user.userId, fieldId, query.from, query.to);
  }

  @Get('venues/:venueId/schedule')
  venueSchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Query() query: VenueScheduleQueryDto,
  ) {
    return this.bookings.venueSchedule(user.userId, venueId, query.date);
  }
}
