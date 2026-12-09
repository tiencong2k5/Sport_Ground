import type { AvailabilitySlot } from './fields.api'

/** Số khung giờ tối đa cho một lần đặt (khớp với backend) */
export const MAX_SELECTED_SLOTS = 4

export interface SlotSelection {
  date: string
  slots: AvailabilitySlot[]
}

export interface SelectionResult {
  selection: SlotSelection | null
  message?: string
}

/**
 * Chọn khung giờ trên lưới: chỉ chọn các khung trống, liên tiếp, cùng ngày.
 * - Bấm khung kề đầu/cuối vùng đang chọn: mở rộng vùng chọn.
 * - Bấm lại khung đầu/cuối: bỏ khung đó.
 * - Bấm khung khác: bắt đầu vùng chọn mới.
 */
export function toggleSlot(
  current: SlotSelection | null,
  date: string,
  daySlots: AvailabilitySlot[],
  index: number,
): SelectionResult {
  const slot = daySlots[index]
  if (!slot || slot.status !== 'available') {
    return { selection: current, message: 'Khung giờ này không còn trống.' }
  }

  if (!current || current.date !== date || current.slots.length === 0) {
    return { selection: { date, slots: [slot] } }
  }

  const first = daySlots.findIndex((item) => item.startAt === current.slots[0].startAt)
  const last = first + current.slots.length - 1

  if (index === first || index === last) {
    const slots = current.slots.filter((item) => item.startAt !== slot.startAt)
    return { selection: slots.length > 0 ? { date, slots } : null }
  }
  if (index > first && index < last) {
    return { selection: { date, slots: [slot] } }
  }
  if (index === last + 1 || index === first - 1) {
    if (current.slots.length >= MAX_SELECTED_SLOTS) {
      return {
        selection: current,
        message: `Mỗi lần đặt tối đa ${MAX_SELECTED_SLOTS} khung giờ liên tiếp.`,
      }
    }
    const slots =
      index > last ? [...current.slots, slot] : [slot, ...current.slots]
    return { selection: { date, slots } }
  }
  return { selection: { date, slots: [slot] } }
}

export function selectionRange(selection: SlotSelection) {
  const first = selection.slots[0]
  const last = selection.slots[selection.slots.length - 1]
  return {
    startAt: first.startAt,
    endAt: last.endAt,
    startTime: first.startTime,
    endTime: last.endTime,
    price: selection.slots.every((slot) => slot.price !== null)
      ? selection.slots.reduce((sum, slot) => sum + (slot.price ?? 0), 0)
      : null,
  }
}
