import { describe, it, expect } from 'vitest'
import { toLocalKey, formatTime } from '../lib/calendar-utils'

describe('toLocalKey', () => {
  it('formats a date as YYYY-MM-DD using local time', () => {
    // Use a local time string to avoid TZ offset flipping the date
    const key = toLocalKey('2025-06-15T10:00:00')
    expect(key).toBe('2025-06-15')
  })

  it('pads single-digit months', () => {
    const key = toLocalKey('2025-03-07T08:00:00')
    expect(key).toBe('2025-03-07')
  })

  it('pads single-digit days', () => {
    const key = toLocalKey('2025-11-04T12:00:00')
    expect(key).toBe('2025-11-04')
  })

  it('handles end-of-year', () => {
    const key = toLocalKey('2025-12-31T23:59:00')
    expect(key).toBe('2025-12-31')
  })
})

describe('formatTime', () => {
  it('formats midnight as 12am', () => {
    expect(formatTime('2025-06-15T00:00:00')).toBe('12am')
  })

  it('formats noon as 12pm', () => {
    expect(formatTime('2025-06-15T12:00:00')).toBe('12pm')
  })

  it('formats 9am with no minutes', () => {
    expect(formatTime('2025-06-15T09:00:00')).toBe('9am')
  })

  it('formats 9:30am with minutes', () => {
    expect(formatTime('2025-06-15T09:30:00')).toBe('9:30am')
  })

  it('formats 1pm hour (13:00)', () => {
    expect(formatTime('2025-06-15T13:00:00')).toBe('1pm')
  })

  it('formats 7:45pm', () => {
    expect(formatTime('2025-06-15T19:45:00')).toBe('7:45pm')
  })

  it('pads minutes with leading zero', () => {
    expect(formatTime('2025-06-15T14:05:00')).toBe('2:05pm')
  })

  it('formats 11:59pm', () => {
    expect(formatTime('2025-06-15T23:59:00')).toBe('11:59pm')
  })
})
