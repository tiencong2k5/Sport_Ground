import { Module } from '@nestjs/common';
import { AvailabilityService } from './availability.service';
import { FieldsController } from './fields.controller';
import { FieldsService } from './fields.service';

@Module({
  controllers: [FieldsController],
  providers: [FieldsService, AvailabilityService],
  exports: [FieldsService, AvailabilityService],
})
export class FieldsModule {}
