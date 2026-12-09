import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Kiểm tra tài nguyên thuộc về chủ sân đang đăng nhập.
 * Trả 404 (thay vì 403) để không lộ sự tồn tại của sân người khác.
 */
@Injectable()
export class OwnershipService {
  constructor(private readonly prisma: PrismaService) {}

  async getOwnedVenue(ownerId: string, venueId: string) {
    const venue = await this.prisma.courtComplex.findFirst({
      where: { id: venueId, ownerId },
    });
    if (!venue) throw new NotFoundException('Không tìm thấy cụm sân');
    return venue;
  }

  async getOwnedField(ownerId: string, fieldId: string) {
    const field = await this.prisma.sportField.findFirst({
      where: { id: fieldId, complex: { ownerId } },
      include: { complex: true },
    });
    if (!field || !field.complex) {
      throw new NotFoundException('Không tìm thấy sân');
    }
    return { ...field, venue: field.complex };
  }
}
