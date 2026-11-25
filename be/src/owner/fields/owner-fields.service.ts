import { ConflictException, Injectable } from '@nestjs/common';
import { BookingStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnershipService } from '../common/ownership.service';
import { VenuesService } from '../venues/venues.service';
import { CreateOwnerFieldDto, UpdateOwnerFieldDto } from './owner-field.dto';

@Injectable()
export class OwnerFieldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
    private readonly venues: VenuesService,
  ) {}

  async findByVenue(ownerId: string, venueId: string) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    return this.prisma.sportField.findMany({
      where: { venueId },
      include: { priceRules: { orderBy: [{ dayType: 'asc' }, { startMinute: 'asc' }] } },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(ownerId: string, fieldId: string) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    return this.prisma.sportField.findUniqueOrThrow({
      where: { id: fieldId },
      include: {
        venue: { include: { hours: { orderBy: { dayOfWeek: 'asc' } } } },
        priceRules: { orderBy: [{ dayType: 'asc' }, { startMinute: 'asc' }] },
      },
    });
  }

  async create(ownerId: string, venueId: string, input: CreateOwnerFieldDto) {
    const venue = await this.ownership.getOwnedVenue(ownerId, venueId);
    await this.assertUniqueName(venueId, input.name);
    return this.prisma.sportField.create({
      data: {
        venueId,
        name: input.name,
        sportType: input.sportType,
        description: input.description,
        pricePerHour: input.pricePerHour,
        location: this.venues.locationOf(venue),
      },
    });
  }

  async update(ownerId: string, fieldId: string, input: UpdateOwnerFieldDto) {
    const field = await this.ownership.getOwnedField(ownerId, fieldId);
    if (input.name && input.name !== field.name) {
      await this.assertUniqueName(field.venue.id, input.name, fieldId);
    }
    return this.prisma.sportField.update({ where: { id: fieldId }, data: input });
  }

  /** Giống xóa cụm sân: chặn khi còn đơn sắp tới, giữ lại nếu đã có lịch sử đơn. */
  async remove(ownerId: string, fieldId: string) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    const upcoming = await this.prisma.booking.count({
      where: {
        fieldId,
        status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        endAt: { gt: new Date() },
      },
    });
    if (upcoming > 0) {
      throw new ConflictException(
        `Sân còn ${upcoming} đơn sắp tới, hãy xử lý trước khi xóa`,
      );
    }

    const hasHistory = await this.prisma.booking.count({ where: { fieldId } });
    if (hasHistory > 0) {
      await this.prisma.sportField.update({
        where: { id: fieldId },
        data: { isActive: false },
      });
      return { deleted: false, deactivated: true };
    }
    await this.prisma.sportField.delete({ where: { id: fieldId } });
    return { deleted: true, deactivated: false };
  }

  private async assertUniqueName(venueId: string, name: string, exceptId?: string) {
    const duplicate = await this.prisma.sportField.findFirst({
      where: {
        venueId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(`Cụm sân đã có sân tên "${name}"`);
    }
  }
}
