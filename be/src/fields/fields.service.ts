import { Injectable, NotFoundException } from '@nestjs/common';
import {
  occupyingBookingWhere,
  overlapsWhere,
} from '../bookings/booking-occupancy';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SearchFieldsDto } from './dto/search-fields.dto';
import { TimeRange, toTimeRange } from './time-range';

@Injectable()
export class FieldsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.sportField.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async search(query: SearchFieldsDto) {
    const range = toTimeRange(query.date, query.startTime, query.endTime);

    const fields = await this.prisma.sportField.findMany({
      where: this.buildSearchWhere(query, range),
      orderBy: [{ location: 'asc' }, { name: 'asc' }],
    });

    const quantity = query.quantity ?? 1;
    if (quantity <= 1) return fields;

    // Chỉ giữ những khu vực còn đủ số sân trống cùng môn để đặt cùng lúc
    const groupSizes = new Map<string, number>();
    for (const field of fields) {
      const key = this.groupKey(field);
      groupSizes.set(key, (groupSizes.get(key) ?? 0) + 1);
    }
    return fields.filter(
      (field) => (groupSizes.get(this.groupKey(field)) ?? 0) >= quantity,
    );
  }

  async getFilterOptions() {
    const [sportTypes, locations] = await Promise.all([
      this.prisma.sportField.findMany({
        where: { isActive: true },
        distinct: ['sportType'],
        select: { sportType: true },
        orderBy: { sportType: 'asc' },
      }),
      this.prisma.sportField.findMany({
        where: { isActive: true },
        distinct: ['location'],
        select: { location: true },
        orderBy: { location: 'asc' },
      }),
    ]);

    return {
      sportTypes: sportTypes.map((item) => item.sportType),
      areas: locations.map((item) => item.location),
    };
  }

  async findById(id: string) {
    const field = await this.prisma.sportField.findFirst({
      where: { id, isActive: true },
    });
    if (!field) {
      throw new NotFoundException('Field not found');
    }
    return field;
  }

  private groupKey(field: { location: string; sportType: string }) {
    return `${field.location.toLowerCase()}|${field.sportType.toLowerCase()}`;
  }

  private buildSearchWhere(
    query: SearchFieldsDto,
    range?: TimeRange,
  ): Prisma.SportFieldWhereInput {
    return {
      isActive: true,
      ...(query.sportType && {
        sportType: { equals: query.sportType, mode: 'insensitive' },
      }),
      ...(query.area && {
        location: { contains: query.area, mode: 'insensitive' },
      }),
      ...(range && {
        bookings: {
          none: {
            ...occupyingBookingWhere(),
            ...overlapsWhere(range.startAt, range.endAt),
          },
        },
      }),
    };
  }
}
