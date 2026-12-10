export interface PriceRuleForm {
  name: string
  dayOfWeek: number | null
  startTime: string
  endTime: string
  pricePerHour: number
  effectiveFrom?: string | null
  effectiveTo?: string | null
  priority?: number
}

export type PriceRuleStatus = 'ACTIVE' | 'INACTIVE'
