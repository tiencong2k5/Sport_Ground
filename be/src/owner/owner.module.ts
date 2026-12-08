import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AvailabilityService } from './availability/availability.service';
import { BlocksController } from './blocks/blocks.controller';
import { BlocksService } from './blocks/blocks.service';
import { OwnerBookingsController } from './bookings/owner-bookings.controller';
import { OwnerBookingsService } from './bookings/owner-bookings.service';
import { ApprovedOwnerGuard } from './common/approved-owner.guard';
import { OwnershipService } from './common/ownership.service';
import { OwnerFieldsController } from './fields/owner-fields.controller';
import { OwnerFieldsService } from './fields/owner-fields.service';
import { CloudinaryService } from './fields/cloudinary.service';
import { PricingController } from './pricing/pricing.controller';
import { PricingService } from './pricing/pricing.service';
import { OwnerRegistrationController } from './registration/owner-registration.controller';
import { OwnerRegistrationService } from './registration/owner-registration.service';
import { RevenueController } from './revenue/revenue.controller';
import { RevenueService } from './revenue/revenue.service';
import { VenuesController } from './venues/venues.controller';
import { VenuesService } from './venues/venues.service';

/**
 * Mục 2 – Chủ sở hữu & Quản lý sân. Mọi API nằm dưới /api/v1/owner/*.
 * Export PricingService và AvailabilityService để mục 1 dùng khi tạo đơn
 * (tính totalPrice, kiểm tra giờ mở cửa và lịch bảo trì).
 */
@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [
    OwnerRegistrationController,
    VenuesController,
    OwnerFieldsController,
    PricingController,
    BlocksController,
    OwnerBookingsController,
    RevenueController,
  ],
  providers: [
    ApprovedOwnerGuard,
    OwnershipService,
    OwnerRegistrationService,
    VenuesService,
    OwnerFieldsService,
    CloudinaryService,
    PricingService,
    AvailabilityService,
    BlocksService,
    OwnerBookingsService,
    RevenueService,
  ],
  exports: [PricingService, AvailabilityService],
})
export class OwnerModule {}
