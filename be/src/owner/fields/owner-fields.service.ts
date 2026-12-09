import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnershipService } from '../common/ownership.service';
import { ownerFieldInclude, toOwnerField } from '../common/owner-response';
import { CreateOwnerFieldDto, UpdateOwnerFieldDto } from './owner-field.dto';
import { CloudinaryService, UploadedFieldImage } from './cloudinary.service';

const defaultOpen = 6 * 60;
const defaultClose = 22 * 60;

@Injectable()
export class OwnerFieldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async findByVenue(ownerId: string, venueId: string) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const fields = await this.prisma.sportField.findMany({
      where: { complexId: venueId },
      include: ownerFieldInclude,
      orderBy: { name: 'asc' },
    });
    return fields.map(toOwnerField);
  }

  async findOne(ownerId: string, fieldId: string) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    const field = await this.prisma.sportField.findUniqueOrThrow({
      where: { id: fieldId },
      include: ownerFieldInclude,
    });
    return {
      ...toOwnerField(field),
      venue: {
        id: field.complex.id,
        name: field.complex.name,
        address: field.complex.address,
        district: field.complex.district ?? '',
        city: field.complex.province ?? '',
        phone: field.complex.phone,
        description: field.complex.description,
        imageUrls: field.complex.images.map(({ imageUrl }) => imageUrl),
        isActive: field.complex.status === 'ACTIVE',
        status: field.complex.status,
      },
    };
  }

  async create(ownerId: string, venueId: string, input: CreateOwnerFieldDto, image?: UploadedFieldImage) {
    await this.ownership.getOwnedVenue(ownerId, venueId);
    await this.assertUniqueName(venueId, input.name);
    if (!image) throw new BadRequestException('Cần tải lên ít nhất một ảnh sân');
    const sportType = await this.prisma.sportType.findFirst({
      where: { name: { equals: input.sportType.trim(), mode: 'insensitive' }, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!sportType) throw new BadRequestException('Môn thể thao đã chọn không còn hoạt động');

    const uploadedImage = await this.cloudinary.uploadFieldImage(image);

    let fieldId: string;
    try {
      fieldId = await this.prisma.$transaction(async (transaction) => {
        const field = await transaction.sportField.create({
          data: {
            complexId: venueId,
            sportTypeId: sportType.id,
            name: input.name,
            code: `${input.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-')}-${randomUUID().slice(0, 8)}`,
            description: input.description,
            operatingHours: {
              create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
                id: randomUUID(),
                dayOfWeek,
                openTime: this.minuteToTime(defaultOpen),
                closeTime: this.minuteToTime(defaultClose),
                slotDuration: input.slotDuration ?? 60,
              })),
            },
            pricingRules: {
              create: {
                id: randomUUID(),
                name: 'Base rate',
                startTime: this.minuteToTime(0),
                endTime: this.minuteToTime(24 * 60),
                pricePerHour: input.pricePerHour,
              },
            },
            images: {
              create: {
                id: randomUUID(),
                imageUrl: uploadedImage.imageUrl,
                publicId: uploadedImage.publicId,
                isPrimary: true,
                displayOrder: 0,
              },
            },
          },
        });
        return field.id;
      });
    } catch (error) {
      await this.cloudinary.deleteImage(uploadedImage.publicId).catch(() => undefined);
      throw error;
    }
    // The caller refreshes the venue after creation; returning the full detail here
    // would repeat ownership and relation queries without adding useful information.
    return { id: fieldId };
  }

  async update(ownerId: string, fieldId: string, input: UpdateOwnerFieldDto) {
    const field = await this.ownership.getOwnedField(ownerId, fieldId);
    if (input.name && input.name !== field.name) {
      await this.assertUniqueName(field.complexId, input.name, fieldId);
    }

    const updatedFieldId = await this.prisma.$transaction(async (transaction) => {
      const data: {
        name?: string;
        description?: string;
        isActive?: boolean;
        sportTypeId?: string;
      } = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isActive !== undefined
          ? {
              isActive: input.isActive,
              ownerSuspended: false,
            }
          : {}),
      };
      if (input.sportType !== undefined) {
        const sportType = await transaction.sportType.findFirst({
          where: {
            name: { equals: input.sportType.trim(), mode: 'insensitive' },
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        if (!sportType) throw new BadRequestException('Môn thể thao đã chọn không còn hoạt động');
        data.sportTypeId = sportType.id;
      }

      const updated = await transaction.sportField.update({
        where: { id: fieldId },
        data,
      });
      if (input.slotDuration !== undefined) {
        await transaction.operatingHour.updateMany({
          where: { fieldId },
          data: { slotDuration: input.slotDuration },
        });
      }
      if (input.pricePerHour !== undefined) {
        const baseRule = await transaction.pricingRule.findFirst({
          where: { fieldId, name: 'Base rate', dayOfWeek: null },
        });
        if (baseRule) {
          await transaction.pricingRule.update({
            where: { id: baseRule.id },
            data: { pricePerHour: input.pricePerHour },
          });
        } else {
          await transaction.pricingRule.create({
            data: {
              id: randomUUID(),
              fieldId,
              name: 'Base rate',
              startTime: this.minuteToTime(0),
              endTime: this.minuteToTime(24 * 60),
              pricePerHour: input.pricePerHour,
            },
          });
        }
      }
      return updated.id;
    });
    return this.findOne(ownerId, updatedFieldId);
  }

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
    await this.prisma.sportField.update({
      where: { id: fieldId },
      data: { isActive: false },
    });
    return { deleted: false, deactivated: true };
  }

  private async assertUniqueName(complexId: string, name: string, exceptId?: string) {
    const duplicate = await this.prisma.sportField.findFirst({
      where: {
        complexId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(`Cụm sân đã có sân tên "${name}"`);
    }
  }

  private minuteToTime(minute: number) {
    const date = new Date(0);
    date.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
    return date;
  }
}
