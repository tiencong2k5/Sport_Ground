import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ScheduleGrid } from '../schedule/ScheduleGrid'
import { useAsyncData } from '../../lib/useAsyncData'
import type { AvailabilitySlot } from './fields.api'
import { selectionRange, toggleSlot, type SlotSelection } from './slot-selection'

const date = '2026-12-10'
const slots: AvailabilitySlot[] = Array.from({ length: 5 }, (_, index) => ({
  startTime: `${String(8 + index).padStart(2, '0')}:00`,
  endTime: `${String(9 + index).padStart(2, '0')}:00`,
  startAt: `${date}T${String(8 + index).padStart(2, '0')}:00:00+07:00`,
  endAt: `${date}T${String(9 + index).padStart(2, '0')}:00:00+07:00`,
  status: 'available',
  price: 100,
}))
const selection = (...indices: number[]): SlotSelection => ({ date, slots: indices.map((index) => slots[index]) })

describe('slot selection rules', () => {
  it('selects first available slot', () => expect(toggleSlot(null, date, slots, 0).selection).toEqual(selection(0)))
  it('rejects unavailable slot', () => expect(toggleSlot(null, date, [{ ...slots[0], status: 'booked' }], 0).selection).toBeNull())
  it('rejects out of range slot', () => expect(toggleSlot(null, date, slots, 9).selection).toBeNull())
  it('starts a new range on another date', () => expect(toggleSlot(selection(0), '2026-12-11', slots, 2).selection).toEqual({ date: '2026-12-11', slots: [slots[2]] }))
  it('extends range to the right', () => expect(toggleSlot(selection(0), date, slots, 1).selection).toEqual(selection(0, 1)))
  it('extends range to the left', () => expect(toggleSlot(selection(1), date, slots, 0).selection).toEqual(selection(0, 1)))
  it('removes the first selected slot', () => expect(toggleSlot(selection(0, 1), date, slots, 0).selection).toEqual(selection(1)))
  it('removes the last selected slot', () => expect(toggleSlot(selection(0, 1), date, slots, 1).selection).toEqual(selection(0)))
  it('clears the only selected slot', () => expect(toggleSlot(selection(2), date, slots, 2).selection).toBeNull())
  it('restarts selection when an interior slot is clicked', () => expect(toggleSlot(selection(0, 1, 2), date, slots, 1).selection).toEqual(selection(1)))
  it('restarts selection after a gap', () => expect(toggleSlot(selection(0), date, slots, 3).selection).toEqual(selection(3)))
  it('enforces the four-slot maximum', () => expect(toggleSlot(selection(0, 1, 2, 3), date, slots, 4).message).toContain('tối đa 4'))
  it('calculates range duration and total price', () => expect(selectionRange(selection(0, 1))).toMatchObject({ startTime: '08:00', endTime: '10:00', price: 200 }))
  it('returns null price when any slot price is unknown', () => expect(selectionRange({ date, slots: [{ ...slots[0], price: null }] }).price).toBeNull())
})

describe('schedule grid interactions', () => {
  it('calls the supplied renderer action on a user click', () => {
    const onPick = vi.fn()
    render(<ScheduleGrid rows={[{ id: '08' }]} columns={[{ id: 'mon' }]} className="test-grid" getRowKey={(row) => row.id} getColumnKey={(column) => column.id} renderRowHeader={(row) => row.id} renderColumnHeader={(column) => column.id} getCell={() => 'free'} renderCell={(cell) => <button onClick={() => onPick(cell)}>Chọn</button>} />)
    fireEvent.click(screen.getByRole('button', { name: 'Chọn' }))
    expect(onPick).toHaveBeenCalledWith('free')
  })
})

describe('generic async data hook with mocked API', () => {
  it('renders the mocked API response after resolving', async () => {
    const request = vi.fn().mockResolvedValue({ count: 3 })
    const { result } = renderHook(() => useAsyncData('dashboard', request))
    await waitFor(() => expect(result.current.data).toEqual({ count: 3 }))
    expect(request).toHaveBeenCalledWith('dashboard')
  })

  it('keeps the error message when a mocked API request fails', async () => {
    const request = vi.fn().mockRejectedValue(new Error('mock failure'))
    const { result } = renderHook(() => useAsyncData('dashboard', request))
    await waitFor(() => expect(result.current.error).toBe('mock failure'))
    expect(result.current.loading).toBe(false)
  })
})
