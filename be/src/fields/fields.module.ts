import { Module } from '@nestjs/common';
import { OwnerModule } from '../owner/owner.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { AvailabilityService } from './availability.service';
import { FieldsController } from './fields.controller';
import { FieldsService } from './fields.service';

@Module({
  imports: [ReviewsModule, OwnerModule],
  controllers: [FieldsController],
  providers: [FieldsService, AvailabilityService],
  exports: [FieldsService, AvailabilityService],
})
export class FieldsModule {}
