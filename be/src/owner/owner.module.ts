// MỤC 2 - Đăng ký toàn bộ controller, service và guard của mục 2; export dịch vụ giá/lịch cho module khác sử dụng khi tích hợp.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import { Module } from '@nestjs/common';
// Nạp { AuthModule } từ ../auth/auth.module để dùng trong file này.
import { AuthModule } from '../auth/auth.module';
// Nạp { AvailabilityService } từ ./availability/availability.service để dùng trong file này.
import { AvailabilityService } from './availability/availability.service';
// Nạp { BlocksController } từ ./blocks/blocks.controller để dùng trong file này.
import { BlocksController } from './blocks/blocks.controller';
// Nạp { BlocksService } từ ./blocks/blocks.service để dùng trong file này.
import { BlocksService } from './blocks/blocks.service';
// Nạp { OwnerBookingsController } từ ./bookings/owner-bookings.controller để dùng trong file này.
import { OwnerBookingsController } from './bookings/owner-bookings.controller';
// Nạp { OwnerBookingsService } từ ./bookings/owner-bookings.service để dùng trong file này.
import { OwnerBookingsService } from './bookings/owner-bookings.service';
// Nạp { ApprovedOwnerGuard } từ ./common/approved-owner.guard để dùng trong file này.
import { ApprovedOwnerGuard } from './common/approved-owner.guard';
// Nạp dịch vụ kiểm tra tài nguyên thuộc chủ đăng nhập.
import { OwnershipService } from './common/ownership.service';
// Nạp { OwnerFieldsController } từ ./fields/owner-fields.controller để dùng trong file này.
import { OwnerFieldsController } from './fields/owner-fields.controller';
// Nạp { OwnerFieldsService } từ ./fields/owner-fields.service để dùng trong file này.
import { OwnerFieldsService } from './fields/owner-fields.service';
// Nạp { PricingController } từ ./pricing/pricing.controller để dùng trong file này.
import { PricingController } from './pricing/pricing.controller';
// Nạp { PricingService } từ ./pricing/pricing.service để dùng trong file này.
import { PricingService } from './pricing/pricing.service';
// Nạp { OwnerRegistrationController } từ ./registration/owner-registration.controller để dùng trong file này.
import { OwnerRegistrationController } from './registration/owner-registration.controller';
// Nạp { OwnerRegistrationService } từ ./registration/owner-registration.service để dùng trong file này.
import { OwnerRegistrationService } from './registration/owner-registration.service';
// Nạp { RevenueController } từ ./revenue/revenue.controller để dùng trong file này.
import { RevenueController } from './revenue/revenue.controller';
// Nạp { RevenueService } từ ./revenue/revenue.service để dùng trong file này.
import { RevenueService } from './revenue/revenue.service';
// Nạp { VenuesController } từ ./venues/venues.controller để dùng trong file này.
import { VenuesController } from './venues/venues.controller';
// Nạp { VenuesService } từ ./venues/venues.service để dùng trong file này.
import { VenuesService } from './venues/venues.service';

/**
 * Mục 2 – Chủ sở hữu & Quản lý sân. Mọi API nằm dưới /api/v1/owner/*.
 * Export PricingService và AvailabilityService để mục 1 dùng khi tạo đơn
 * (tính totalPrice, kiểm tra giờ mở cửa và lịch bảo trì).
 */
// Khai báo các thành phần NestJS của module chủ sân.
@Module({
  // Những module mà OwnerModule sử dụng, ở đây là chức năng xác thực.
  imports: [AuthModule],
  // Đăng ký các lớp tiếp nhận HTTP request của phần chủ sân.
  controllers: [
    OwnerRegistrationController,
    VenuesController,
    OwnerFieldsController,
    PricingController,
    BlocksController,
    OwnerBookingsController,
    RevenueController,
  ],
  // Đăng ký service/guard để NestJS có thể inject vào nơi cần dùng.
  providers: [
    ApprovedOwnerGuard,
    OwnershipService,
    OwnerRegistrationService,
    VenuesService,
    OwnerFieldsService,
    PricingService,
    AvailabilityService,
    BlocksService,
    OwnerBookingsService,
    RevenueService,
  ],
  // Công bố service cho module khác import khi tích hợp.
  exports: [PricingService, AvailabilityService],
})
export class OwnerModule {}
