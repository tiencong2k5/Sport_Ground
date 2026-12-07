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
import { BookingsService } from './bookings.service';
import { BookingContactDto } from './dto/booking-contact.dto';
import { BookingHistoryQueryDto } from './dto/booking-history-query.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { HoldBookingDto } from './dto/hold-booking.dto';

@UseGuards(JwtAuthGuard)
@Controller('bookings')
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
    @Body() input: BookingContactDto,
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
