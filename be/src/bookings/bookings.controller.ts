import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BookingsService } from './bookings.service';
import { BookingHistoryQueryDto } from './dto/booking-history-query.dto';
import { BookingNoteDto } from './dto/booking-note.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { HoldBookingDto } from './dto/hold-booking.dto';

@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  findMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: BookingHistoryQueryDto,
  ) {
    return this.bookings.findMine(user, query);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateBookingDto,
  ) {
    return this.bookings.create(user, input);
  }

  @Post('holds')
  hold(@CurrentUser() user: AuthenticatedUser, @Body() input: HoldBookingDto) {
    return this.bookings.hold(user, input);
  }

  @Post('holds/:id/confirm')
  confirmHold(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: BookingNoteDto,
  ) {
    return this.bookings.confirmHold(user, id, input);
  }

  @Delete('holds/:id')
  @HttpCode(204)
  releaseHold(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.bookings.releaseHold(user, id);
  }

  @Patch(':id/cancel')
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: CancelBookingDto,
  ) {
    return this.bookings.cancel(user, id, input);
  }
}
