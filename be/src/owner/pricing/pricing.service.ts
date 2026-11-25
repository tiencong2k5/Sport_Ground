import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnershipService } from '../common/ownership.service';
import { PriceRuleDto, SetPriceRulesDto } from './price-rule.dto';
import { calculatePrice, findPriceRuleError, PriceQuote } from './price-calculator';

/**
 * Bảng giá theo giờ / giờ vàng / cuối tuần.
 * `quote()` được export để mục 1 tính và lưu `Booking.totalPrice` khi tạo đơn.
 */
@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
  ) {}

  async getRules(ownerId: string, fieldId: string) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    return this.prisma.priceRule.findMany({
      where: { fieldId },
      orderBy: [{ dayType: 'asc' }, { startMinute: 'asc' }],
    });
  }

  /** Thay toàn bộ bảng giá của sân trong một transaction. */
  async setRules(ownerId: string, fieldId: string, input: SetPriceRulesDto) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    const rules = input.rules.map((rule: PriceRuleDto) => ({
      ...rule,
      label: rule.label ?? null,
    }));
    const error = findPriceRuleError(rules);
    if (error) throw new BadRequestException(error);

    await this.prisma.$transaction([
      this.prisma.priceRule.deleteMany({ where: { fieldId } }),
      this.prisma.priceRule.createMany({
        data: rules.map((rule) => ({ ...rule, fieldId })),
      }),
    ]);
    return this.getRules(ownerId, fieldId);
  }

  async quoteForOwner(ownerId: string, fieldId: string, startAt: Date, endAt: Date) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    return this.quote(fieldId, startAt, endAt);
  }

  /** Tính giá cho một khoảng thời gian bất kỳ của một sân (không kiểm tra quyền). */
  async quote(fieldId: string, startAt: Date, endAt: Date): Promise<PriceQuote> {
    if (endAt <= startAt) {
      throw new BadRequestException('endAt phải sau startAt');
    }
    const field = await this.prisma.sportField.findUnique({
      where: { id: fieldId },
      select: { pricePerHour: true, priceRules: true },
    });
    if (!field) throw new NotFoundException('Không tìm thấy sân');
    return calculatePrice(field.pricePerHour, field.priceRules, startAt, endAt);
  }
}
