import { Prisma, PricingRule } from '../../generated/prisma/client';
import { timeToMinute } from '../pricing/price-calculator';

export const ownerFieldInclude = {
  complex: { include: { images: { orderBy: [{ displayOrder: 'asc' as const }, { createdAt: 'asc' as const }] } } },
  sportType: true,
  images: { orderBy: [{ displayOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
  operatingHours: { orderBy: { dayOfWeek: 'asc' as const } },
  pricingRules: { orderBy: [{ dayOfWeek: 'asc' as const }, { startTime: 'asc' as const }] },
} satisfies Prisma.SportFieldInclude;

export type OwnerFieldRecord = Prisma.SportFieldGetPayload<{
  include: typeof ownerFieldInclude;
}>;

export function toPriceRule(rule: PricingRule) {
  return {
    id: rule.id,
    name: rule.name,
    dayOfWeek: rule.dayOfWeek,
    startTime: formatTime(rule.startTime),
    endTime: formatTime(rule.endTime),
    pricePerHour: Number(rule.pricePerHour),
    effectiveFrom: rule.effectiveFrom?.toISOString().slice(0, 10) ?? null,
    effectiveTo: rule.effectiveTo?.toISOString().slice(0, 10) ?? null,
    priority: rule.priority,
    status: rule.status,
  };
}

export function toOwnerField(field: OwnerFieldRecord) {
  const defaultRule = field.pricingRules.find(
    (rule) => rule.name === 'Base rate' && rule.dayOfWeek === null,
  );
  const prices = field.pricingRules
    .filter((rule) => rule.status === 'ACTIVE')
    .map((rule) => Number(rule.pricePerHour));
  return {
    id: field.id,
    name: field.name,
    sportType: field.sportType.name,
    description: field.description,
    pricePerHour: defaultRule
      ? Number(defaultRule.pricePerHour)
      : prices.length
        ? Math.min(...prices)
        : 0,
    slotDuration: field.operatingHours[0]?.slotDuration ?? 60,
    isActive: field.isActive,
    venueId: field.complexId,
    imageUrls: field.images.map(({ imageUrl }) => imageUrl),
    priceRules: field.pricingRules.map(toPriceRule),
  };
}

export function toOperatingHours(
  hours: OwnerFieldRecord['operatingHours'],
) {
  return hours.map((hour) => ({
    dayOfWeek: hour.dayOfWeek,
    openMinute: timeToMinute(hour.openTime),
    closeMinute: hour.closeTime.getUTCHours() === 0 && hour.closeTime.getUTCMinutes() === 0
      ? 24 * 60
      : timeToMinute(hour.closeTime),
    isClosed: hour.isClosed,
    slotDuration: hour.slotDuration,
  }));
}

function formatTime(time: Date) {
  return `${String(time.getUTCHours()).padStart(2, '0')}:${String(time.getUTCMinutes()).padStart(2, '0')}`;
}
