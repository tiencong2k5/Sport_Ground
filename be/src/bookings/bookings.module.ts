import { Module } from '@nestjs/common';
import { OwnerModule } from '../owner/owner.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [OwnerModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
