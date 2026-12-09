import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnershipService } from '../common/ownership.service';
import { CloudinaryService, UploadedFieldImage } from '../fields/cloudinary.service';
import { formatMinute } from '../common/vn-time';
import {
  ownerFieldInclude,
  OwnerFieldRecord,
  toOperatingHours,
  toOwnerField,
} from '../common/owner-response';
import {
  CreateVenueDto,
  OperatingHourDto,
  SetOperatingHoursDto,
  UpdateVenueDto,
} from './venue.dto';

const DEFAULT_OPEN = 6 * 60;
const DEFAULT_CLOSE = 22 * 60;
const DEFAULT_SLOT_MINUTES = 60;
const TIME_STEP = 30;
const venueInclude = {
  images: { orderBy: [{ displayOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
  fields: {
    include: ownerFieldInclude,
    orderBy: { name: 'asc' as const },
  },
  _count: { select: { fields: true } },
} satisfies Prisma.CourtComplexInclude;

type VenueRecord = Prisma.CourtComplexGetPayload<{ include: typeof venueInclude }>;

@Injectable()
export class VenuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async findMine(ownerId: string) {
    const venues = await this.prisma.courtComplex.findMany({
      where: { ownerId },
      include: venueInclude,
      orderBy: { createdAt: 'desc' },
    });
    return venues.map((venue) => this.toVenue(venue));
  }

  async findOne(ownerId: string, venueId: string) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const venue = await this.prisma.courtComplex.findUniqueOrThrow({
      where: { id: venueId },
      include: venueInclude,
    });
    return this.toVenue(venue);
  }

  async create(ownerId: string, input: CreateVenueDto, image: UploadedFieldImage) {
    const now = new Date();
    const uploaded = await this.cloudinary.uploadImage(image, 'sport-ground/venues');
    let venueId: string;
    try {
      venueId = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.courtComplex.create({
      data: {
        id: randomUUID(),
        ownerId,
        name: input.name,
        address: input.address,
        district: input.district,
        province: input.city,
        latitude: input.latitude,
        longitude: input.longitude,
        phone: input.phone,
        description: input.description,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
        images: { create: { id: randomUUID(), imageUrl: uploaded.imageUrl, publicId: uploaded.publicId, isPrimary: true, displayOrder: 0 } },
      },
        select: { id: true },
        });
        return created.id;
      });
    } catch (error) {
      await this.cloudinary.deleteImage(uploaded.publicId).catch(() => undefined);
      throw error;
    }
    // The create form only needs the new identifier to navigate to its detail page.
    // Avoid a second, fully joined read of every field, image, price and operating hour.
    return { id: venueId };
  }

  async update(ownerId: string, venueId: string, input: UpdateVenueDto) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const { city, isActive, latitude, longitude, ...data } = input;
    await this.prisma.courtComplex.update({
      where: { id: venueId },
      data: {
        ...data,
        ...(latitude !== undefined ? { latitude } : {}),
        ...(longitude !== undefined ? { longitude } : {}),
        ...(city !== undefined ? { province: city } : {}),
        ...(isActive !== undefined ? { status: isActive ? 'ACTIVE' : 'INACTIVE' } : {}),
      },
    });
    return this.findOne(ownerId, venueId);
  }

  async setHours(ownerId: string, venueId: string, input: SetOperatingHoursDto) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const days = new Set(input.days.map((day) => day.dayOfWeek));
    if (days.size !== 7) {
      throw new BadRequestException('Cần khai báo đủ 7 ngày, mỗi ngày một lần');
    }

    const fields = await this.prisma.sportField.findMany({
      where: { complexId: venueId },
      include: { operatingHours: { take: 1 } },
    });
    for (const field of fields) {
      this.validateHours(input.days, field.operatingHours[0]?.slotDuration ?? DEFAULT_SLOT_MINUTES);
    }

    const fieldIds = fields.map(({ id }) => id);
    if (!fieldIds.length) return [];
    await this.prisma.$transaction(async (transaction) => {
      await transaction.operatingHour.deleteMany({ where: { fieldId: { in: fieldIds } } });
      await transaction.operatingHour.createMany({
        data: fields.flatMap((field) => {
          const slotDuration =
            field.operatingHours[0]?.slotDuration ?? DEFAULT_SLOT_MINUTES;
          return input.days.map((day) => ({
            id: randomUUID(),
            fieldId: field.id,
            dayOfWeek: day.dayOfWeek,
            openTime: this.minuteToTime(day.openMinute),
            closeTime: this.minuteToTime(day.closeMinute),
            slotDuration,
            isClosed: day.isClosed,
          }));
        }),
      });
    });
    const firstFieldId = fieldIds[0];
    const hours = await this.prisma.operatingHour.findMany({
      where: { fieldId: firstFieldId },
      orderBy: [{ fieldId: 'asc' }, { dayOfWeek: 'asc' }],
    });
    return hours.map((hour) => ({
      dayOfWeek: hour.dayOfWeek,
      openMinute: hour.openTime.getUTCHours() * 60 + hour.openTime.getUTCMinutes(),
      closeMinute:
        hour.closeTime.getUTCHours() === 0 && hour.closeTime.getUTCMinutes() === 0
          ? 24 * 60
          : hour.closeTime.getUTCHours() * 60 + hour.closeTime.getUTCMinutes(),
      isClosed: hour.isClosed,
    }));
  }

  async remove(ownerId: string, venueId: string) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const upcoming = await this.prisma.booking.count({
      where: {
        field: { complexId: venueId },
        status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        endAt: { gt: new Date() },
      },
    });
    if (upcoming > 0) {
      throw new ConflictException(
        `Cụm sân còn ${upcoming} đơn sắp tới, hãy xử lý trước khi xóa`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.sportField.updateMany({
        where: { complexId: venueId },
        data: { isActive: false },
      }),
      this.prisma.courtComplex.update({
        where: { id: venueId },
        data: { status: 'INACTIVE', updatedAt: new Date() },
      }),
    ]);
    return { deleted: false, deactivated: true };
  }

  locationOf(venue: { address: string; district: string | null; province: string | null }) {
    return [venue.address, venue.district, venue.province].filter(Boolean).join(', ');
  }

  private toVenue(venue: VenueRecord) {
    const firstField = venue.fields[0];
    const operatingHours = firstField
      ? toOperatingHours(firstField.operatingHours)
      : Array.from({ length: 7 }, (_, dayOfWeek) => ({
          dayOfWeek,
          openMinute: DEFAULT_OPEN,
          closeMinute: DEFAULT_CLOSE,
          isClosed: false,
          slotDuration: DEFAULT_SLOT_MINUTES,
        }));
    return {
      id: venue.id,
      name: venue.name,
      address: venue.address,
      district: venue.district ?? '',
      city: venue.province ?? '',
      phone: venue.phone,
      description: venue.description,
      latitude: venue.latitude === null ? null : Number(venue.latitude),
      longitude: venue.longitude === null ? null : Number(venue.longitude),
      imageUrls: venue.images.map(({ imageUrl }) => imageUrl),
      slotMinutes: operatingHours[0]?.slotDuration ?? DEFAULT_SLOT_MINUTES,
      isActive: venue.status === 'ACTIVE',
      status: venue.status,
      hours: operatingHours,
      _count: venue._count,
      fields: venue.fields.map((field: OwnerFieldRecord) => toOwnerField(field)),
    };
  }

  private minuteToTime(minute: number) {
    const date = new Date(0);
    date.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
    return date;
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
