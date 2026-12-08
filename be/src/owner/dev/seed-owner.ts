/**
 * Dữ liệu mẫu cho mục 2 (chỉ dùng khi phát triển cục bộ).
 * Chạy: npm run db:seed:owner         (chạy lại nhiều lần không bị nhân đôi dữ liệu)
 *       npm run db:seed:owner:reset   (xóa mọi cụm sân của chủ sân demo rồi tạo lại,
 *                                      để lịch đặt mẫu tính lại theo ngày hôm nay – dùng trước buổi demo)
 *
 * Tài khoản tạo ra:
 *   Chủ sân (đã duyệt): owner.demo@sportground.test / OwnerDemo@2026
 *   Khách hàng:         customer.demo@sportground.test / CustomerDemo@2026
 */
import * as bcrypt from 'bcrypt';
import {
  BookingStatus,
  DayType,
  OwnerStatus,
  UserRole,
} from '../../generated/prisma/client';
import { calculatePrice } from '../pricing/price-calculator';
import { addDays, toVnParts, vnDateMinuteToInstant } from '../common/vn-time';
import { createDevPrisma } from './dev-prisma';

const OWNER = { email: 'owner.demo@sportground.test', password: 'OwnerDemo@2026', name: 'Chủ sân Demo' };
const CUSTOMER = { email: 'customer.demo@sportground.test', password: 'CustomerDemo@2026', name: 'Khách Demo' };
const VENUE_NAME = 'Cụm sân Demo Cầu Giấy';

async function main() {
  const { prisma, close } = createDevPrisma();
  try {
    const owner = await prisma.user.upsert({
      where: { email: OWNER.email },
      update: { role: UserRole.OWNER },
      create: {
        email: OWNER.email,
        name: OWNER.name,
        passwordHash: await bcrypt.hash(OWNER.password, 12),
        role: UserRole.OWNER,
      },
    });
    await prisma.ownerProfile.upsert({
      where: { userId: owner.id },
      update: { status: OwnerStatus.APPROVED, reviewedAt: new Date() },
      create: {
        userId: owner.id,
        businessName: 'Công ty TNHH Sân Demo',
        phone: '0912345678',
        address: '123 Xuân Thủy, Cầu Giấy, Hà Nội',
        status: OwnerStatus.APPROVED,
        reviewedAt: new Date(),
      },
    });
    const customer = await prisma.user.upsert({
      where: { email: CUSTOMER.email },
      update: {},
      create: {
        email: CUSTOMER.email,
        name: CUSTOMER.name,
        passwordHash: await bcrypt.hash(CUSTOMER.password, 12),
      },
    });

    if (process.argv.includes('--reset')) {
      // Đơn đặt giữ khóa ngoại Restrict tới sân nên phải xóa trước; cụm sân xóa kéo theo sân, giá, giờ, lịch khóa.
      const removedBookings = await prisma.booking.deleteMany({
        where: { field: { venue: { ownerId: owner.id } } },
      });
      const removedVenues = await prisma.venue.deleteMany({ where: { ownerId: owner.id } });
      console.log(`Đã xóa ${removedVenues.count} cụm sân và ${removedBookings.count} đơn của chủ sân demo.`);
    }

    if (await prisma.venue.findFirst({ where: { ownerId: owner.id, name: VENUE_NAME } })) {
      console.log('Dữ liệu mẫu đã tồn tại, bỏ qua tạo cụm sân.');
      return;
    }

    const location = '123 Xuân Thủy, Cầu Giấy, Hà Nội';
    const venue = await prisma.venue.create({
      data: {
        ownerId: owner.id,
        name: VENUE_NAME,
        address: '123 Xuân Thủy',
        district: 'Cầu Giấy',
        city: 'Hà Nội',
        phone: '0912345678',
        description: 'Cụm sân cỏ nhân tạo, có mái che và bãi gửi xe.',
        slotMinutes: 60,
        hours: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            openMinute: 6 * 60,
            closeMinute: dayOfWeek === 0 || dayOfWeek === 6 ? 23 * 60 : 22 * 60,
            isClosed: false,
          })),
        },
      },
    });

    // Bảng giá: ngày thường 300k, giờ vàng 17h–21h 450k; cuối tuần 400k, giờ vàng 500k.
    const priceRules = [
      { dayType: DayType.WEEKDAY, startMinute: 17 * 60, endMinute: 21 * 60, pricePerHour: 450_000, label: 'Giờ vàng' },
      { dayType: DayType.WEEKEND, startMinute: 6 * 60, endMinute: 17 * 60, pricePerHour: 400_000, label: 'Cuối tuần' },
      { dayType: DayType.WEEKEND, startMinute: 17 * 60, endMinute: 23 * 60, pricePerHour: 500_000, label: 'Giờ vàng cuối tuần' },
    ];
    const fields = [];
    for (const [name, sportType, price] of [
      ['Sân 1', 'Bóng đá 5', 300_000],
      ['Sân 2', 'Bóng đá 5', 300_000],
      ['Sân 3', 'Bóng đá 7', 600_000],
    ] as const) {
      fields.push(
        await prisma.sportField.create({
          data: {
            venueId: venue.id,
            name,
            sportType,
            location,
            pricePerHour: price,
            priceRules: {
              create: priceRules.map((rule) => ({
                ...rule,
                pricePerHour: sportType === 'Bóng đá 7' ? rule.pricePerHour * 2 : rule.pricePerHour,
              })),
            },
          },
          include: { priceRules: true },
        }),
      );
    }

    // Một ít đơn mẫu: vài đơn đã xác nhận trong 10 ngày qua (cho thống kê) và vài đơn chờ duyệt sắp tới.
    const today = toVnParts(new Date()).date;
    const samples: { field: number; dayOffset: number; hour: number; status: BookingStatus }[] = [
      { field: 0, dayOffset: -9, hour: 18, status: BookingStatus.CONFIRMED },
      { field: 1, dayOffset: -7, hour: 19, status: BookingStatus.CONFIRMED },
      { field: 2, dayOffset: -5, hour: 8, status: BookingStatus.CONFIRMED },
      { field: 0, dayOffset: -3, hour: 20, status: BookingStatus.CONFIRMED },
      { field: 1, dayOffset: -1, hour: 17, status: BookingStatus.CONFIRMED },
      { field: 0, dayOffset: 1, hour: 18, status: BookingStatus.PENDING },
      { field: 1, dayOffset: 1, hour: 19, status: BookingStatus.PENDING },
      { field: 2, dayOffset: 2, hour: 9, status: BookingStatus.CONFIRMED },
      { field: 0, dayOffset: 3, hour: 20, status: BookingStatus.PENDING },
    ];
    for (const sample of samples) {
      const field = fields[sample.field];
      const date = addDays(today, sample.dayOffset);
      const startAt = vnDateMinuteToInstant(date, sample.hour * 60);
      const endAt = vnDateMinuteToInstant(date, (sample.hour + 1) * 60);
      await prisma.booking.create({
        data: {
          userId: customer.id,
          fieldId: field.id,
          startAt,
          endAt,
          status: sample.status,
          totalPrice: calculatePrice(field.pricePerHour, field.priceRules, startAt, endAt).totalPrice,
          decidedAt: sample.status === BookingStatus.CONFIRMED ? new Date() : null,
        },
      });
    }

    // Lịch bảo trì mẫu: Sân 2, 6h–10h ngày kia.
    await prisma.fieldBlock.create({
      data: {
        fieldId: fields[1].id,
        startAt: vnDateMinuteToInstant(addDays(today, 2), 6 * 60),
        endAt: vnDateMinuteToInstant(addDays(today, 2), 10 * 60),
        reason: 'Thay lưới khung thành',
      },
    });

    console.log(`Đã tạo ${VENUE_NAME} với ${fields.length} sân, ${samples.length} đơn mẫu.`);
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
