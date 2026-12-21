import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnershipService } from '../common/ownership.service';
import { toPriceRule } from '../common/owner-response';
import { PriceRuleDto, SetPriceRulesDto } from './price-rule.dto';
import {
  calculatePrice,
  minuteToTime,
  PriceQuote,
  timeRangeEndMinute,
  timeToMinute,
  validatePriceRuleForm,
} from './price-calculator';

@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
  ) {}

  async getRules(ownerId: string, fieldId: string) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    const rules = await this.prisma.pricingRule.findMany({
      where: { fieldId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return rules.map(toPriceRule);
  }

  async setRules(ownerId: string, fieldId: string, input: SetPriceRulesDto) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    const mappedRules = input.rules.map((rule: PriceRuleDto) => ({
      dayOfWeek: rule.dayOfWeek ?? null,
      startMinute: this.parseTime(rule.startTime),
      endMinute: rule.endTime === '00:00' ? 24 * 60 : this.parseTime(rule.endTime),
      pricePerHour: rule.pricePerHour,
      name: rule.name,
      priority: rule.priority ?? 0,
      status: 'ACTIVE',
      effectiveFrom: rule.effectiveFrom ?? null,
      effectiveTo: rule.effectiveTo ?? null,
    }));
    const error = validatePriceRuleForm(mappedRules);
    if (error) throw new BadRequestException(error);
    for (const rule of mappedRules) {
      if (rule.effectiveFrom && rule.effectiveTo && rule.effectiveFrom > rule.effectiveTo) {
        throw new BadRequestException('effectiveTo phải bằng hoặc sau effectiveFrom');
      }
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.pricingRule.deleteMany({ where: { fieldId } });
      if (mappedRules.length) {
        await transaction.pricingRule.createMany({
          data: mappedRules.map((rule) => ({
            id: randomUUID(),
            fieldId,
            name: rule.name,
            dayOfWeek: rule.dayOfWeek,
            startTime: minuteToTime(rule.startMinute),
            endTime: minuteToTime(rule.endMinute),
            pricePerHour: rule.pricePerHour,
            effectiveFrom: rule.effectiveFrom
              ? new Date(`${rule.effectiveFrom}T00:00:00.000Z`)
              : null,
            effectiveTo: rule.effectiveTo
              ? new Date(`${rule.effectiveTo}T00:00:00.000Z`)
              : null,
            priority: rule.priority,
            status: rule.status,
          })),
        });
      }
    });
    return this.getRules(ownerId, fieldId);
  }

  async quoteForOwner(ownerId: string, fieldId: string, startAt: Date, endAt: Date) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    return this.quote(fieldId, startAt, endAt);
  }

  async quote(fieldId: string, startAt: Date, endAt: Date): Promise<PriceQuote> {
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    const field = await this.prisma.sportField.findUnique({
      where: { id: fieldId },
      include: { pricingRules: true },
    });
    if (!field) throw new NotFoundException('Không tìm thấy sân');
    const rules = field.pricingRules.map((rule) => ({
      dayOfWeek: rule.dayOfWeek,
      startMinute: timeToMinute(rule.startTime),
      endMinute: timeRangeEndMinute(rule.endTime),
      pricePerHour: Number(rule.pricePerHour),
      name: rule.name,
      priority: rule.priority,
      status: rule.status,
      effectiveFrom: rule.effectiveFrom?.toISOString().slice(0, 10) ?? null,
      effectiveTo: rule.effectiveTo?.toISOString().slice(0, 10) ?? null,
    }));
    return { ...calculatePrice(rules, startAt, endAt), quoteVersion: field.pricingRules.map((rule) => rule.id).sort().join(',') };
  }

  private parseTime(value: string) {
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  }
}
