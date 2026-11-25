import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { BookingStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnershipService } from '../common/ownership.service';
import { formatMinute } from '../common/vn-time';
import {
  CreateVenueDto,
  OperatingHourDto,
  SetOperatingHoursDto,
  UpdateVenueDto,
} from './venue.dto';

/** Giờ mặc định khi tạo cụm sân mới: 06:00 – 22:00 mọi ngày. */
const DEFAULT_OPEN = 6 * 60;
const DEFAULT_CLOSE = 22 * 60;
const TIME_STEP = 30;

@Injectable()
export class VenuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
  ) {}

  findMine(ownerId: string) {
    return this.prisma.venue.findMany({
      where: { ownerId },
      include: {
        hours: { orderBy: { dayOfWeek: 'asc' } },
        _count: { select: { fields: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(ownerId: string, venueId: string) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    return this.prisma.venue.findUniqueOrThrow({
      where: { id: venueId },
      include: {
        hours: { orderBy: { dayOfWeek: 'asc' } },
        fields: { orderBy: { name: 'asc' } },
      },
    });
  }

  create(ownerId: string, input: CreateVenueDto) {
    return this.prisma.venue.create({
      data: {
        ownerId,
        name: input.name,
        address: input.address,
        district: input.district,
        city: input.city,
        phone: input.phone,
        description: input.description,
        imageUrls: input.imageUrls ?? [],
        slotMinutes: input.slotMinutes ?? 60,
        hours: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            openMinute: DEFAULT_OPEN,
            closeMinute: DEFAULT_CLOSE,
            isClosed: false,
          })),
        },
      },
      include: { hours: { orderBy: { dayOfWeek: 'asc' } } },
    });
  }

  async update(ownerId: string, venueId: string, input: UpdateVenueDto) {
    const venue = await this.ownership.getOwnedVenue(ownerId, venueId);

    if (input.slotMinutes !== undefined && input.slotMinutes !== venue.slotMinutes) {
      const hours = await this.prisma.venueOperatingHour.findMany({
        where: { venueId },
      });
      this.validateHours(hours, input.slotMinutes);
    }

    const updated = await this.prisma.venue.update({
      where: { id: venueId },
      data: input,
      include: { hours: { orderBy: { dayOfWeek: 'asc' } } },
    });

    // Đổi địa chỉ thì cập nhật luôn `location` của các sân con (mục 1 đang hiển thị trường này).
    if (input.address || input.district || input.city) {
      await this.prisma.sportField.updateMany({
        where: { venueId },
        data: { location: this.locationOf(updated) },
      });
    }
    return updated;
  }

  async setHours(ownerId: string, venueId: string, input: SetOperatingHoursDto) {
    const venue = await this.ownership.getOwnedVenue(ownerId, venueId);
    const days = new Set(input.days.map((day) => day.dayOfWeek));
    if (days.size !== 7) {
      throw new BadRequestException('Cần khai báo đủ 7 ngày, mỗi ngày một lần');
    }
    this.validateHours(input.days, venue.slotMinutes);

    await this.prisma.$transaction(
      input.days.map((day) =>
        this.prisma.venueOperatingHour.upsert({
          where: { venueId_dayOfWeek: { venueId, dayOfWeek: day.dayOfWeek } },
          create: { venueId, ...day },
          update: {
            openMinute: day.openMinute,
            closeMinute: day.closeMinute,
            isClosed: day.isClosed,
          },
        }),
      ),
    );
    return this.prisma.venueOperatingHour.findMany({
      where: { venueId },
      orderBy: { dayOfWeek: 'asc' },
    });
  }

  /**
   * Xóa cụm sân. Không cho xóa khi còn đơn sắp tới đang chờ/đã xác nhận.
   * Nếu đã từng có đơn (cần giữ lịch sử, doanh thu) thì chỉ ngừng hoạt động.
   */
  async remove(ownerId: string, venueId: string) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const upcoming = await this.prisma.booking.count({
      where: {
        field: { venueId },
        status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        endAt: { gt: new Date() },
      },
    });
    if (upcoming > 0) {
      throw new ConflictException(
        `Cụm sân còn ${upcoming} đơn sắp tới, hãy xử lý trước khi xóa`,
      );
    }

    const hasHistory = await this.prisma.booking.count({
      where: { field: { venueId } },
    });
    if (hasHistory > 0) {
      await this.prisma.$transaction([
        this.prisma.sportField.updateMany({
          where: { venueId },
          data: { isActive: false },
        }),
        this.prisma.venue.update({
          where: { id: venueId },
          data: { isActive: false },
        }),
      ]);
      return { deleted: false, deactivated: true };
    }

    await this.prisma.venue.delete({ where: { id: venueId } });
    return { deleted: true, deactivated: false };
  }

  locationOf(venue: { address: string; district: string; city: string }) {
    return `${venue.address}, ${venue.district}, ${venue.city}`;
  }

  private validateHours(
    days: Pick<OperatingHourDto, 'dayOfWeek' | 'openMinute' | 'closeMinute' | 'isClosed'>[],
    slotMinutes: number,
  ) {
    for (const day of days) {
      if (day.isClosed) continue;
      const label = `Ngày ${day.dayOfWeek}`;
      if (day.openMinute % TIME_STEP !== 0 || day.closeMinute % TIME_STEP !== 0) {
        throw new BadRequestException(
          `${label}: giờ mở/đóng cửa phải là bội số của ${TIME_STEP} phút`,
        );
      }
      if (day.closeMinute <= day.openMinute) {
        throw new BadRequestException(`${label}: giờ đóng cửa phải sau giờ mở cửa`);
      }
      if (day.closeMinute - day.openMinute < slotMinutes) {
        throw new BadRequestException(
          `${label}: thời gian mở cửa (${formatMinute(day.openMinute)}–${formatMinute(day.closeMinute)}) ngắn hơn một khung giờ ${slotMinutes} phút`,
        );
      }
    }
  }
}
