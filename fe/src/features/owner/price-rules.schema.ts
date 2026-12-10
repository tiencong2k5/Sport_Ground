import type { PriceRuleForm } from '../../../../shared/price-rules'

export type PriceRuleInput = Pick<PriceRuleForm, 'name' | 'dayOfWeek' | 'startTime' | 'endTime' | 'pricePerHour' | 'priority' | 'effectiveFrom' | 'effectiveTo'>
export type PriceRuleValidation = { valid: true } | { valid: false; message: string }

export function validatePriceRules(rules: readonly PriceRuleInput[]): PriceRuleValidation {
  for (const rule of rules) {
    if (!rule.name.trim()) return { valid: false, message: 'Nhập tên quy tắc giá.' }
    const start = timeToMinute(rule.startTime)
    const end = rule.endTime === '00:00' ? 1440 : timeToMinute(rule.endTime)
    if (start === null || end === null) return { valid: false, message: 'Giờ phải đúng định dạng HH:mm.' }
    if (start % 30 || end % 30) return { valid: false, message: 'Giờ của khung giá phải tròn 30 phút.' }
    if (end <= start) return { valid: false, message: 'Giờ kết thúc khung giá phải sau giờ bắt đầu.' }
    if (!Number.isInteger(rule.pricePerHour) || rule.pricePerHour < 0) {
      return { valid: false, message: 'Giá phải là số nguyên ≥ 0.' }
    }
    if (rule.effectiveFrom && rule.effectiveTo && rule.effectiveTo < rule.effectiveFrom) {
      return { valid: false, message: 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.' }
    }
  }
  for (let index = 0; index < rules.length; index += 1) {
    for (let nextIndex = index + 1; nextIndex < rules.length; nextIndex += 1) {
      const first = rules[index]
      const second = rules[nextIndex]
      if (first.dayOfWeek !== second.dayOfWeek || (first.priority ?? 0) !== (second.priority ?? 0)) continue
      if (first.effectiveFrom && second.effectiveTo && first.effectiveFrom > second.effectiveTo) continue
      if (second.effectiveFrom && first.effectiveTo && second.effectiveFrom > first.effectiveTo) continue
      const firstStart = timeToMinute(first.startTime)!
      const firstEnd = first.endTime === '00:00' ? 1440 : timeToMinute(first.endTime)!
      const secondStart = timeToMinute(second.startTime)!
      const secondEnd = second.endTime === '00:00' ? 1440 : timeToMinute(second.endTime)!
      if (firstStart < secondEnd && secondStart < firstEnd) {
        return { valid: false, message: 'Các khung cùng thứ và độ ưu tiên bị chồng giờ.' }
      }
    }
  }
  return { valid: true }
}

export function isPriceRuleInput(value: unknown): value is PriceRuleInput {
  if (typeof value !== 'object' || value === null) return false
  const rule = value as Record<string, unknown>
  return typeof rule.name === 'string' &&
    typeof rule.startTime === 'string' &&
    typeof rule.endTime === 'string' &&
    typeof rule.pricePerHour === 'number' &&
    (rule.dayOfWeek === null || typeof rule.dayOfWeek === 'number')
}

function timeToMinute(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null
}
