import { describe, it, expect } from 'vitest'
import { zipToBorough, bestImage } from '../lib/ticketmaster-events'

describe('zipToBorough', () => {
  it('maps Manhattan 100xx ZIPs', () => {
    expect(zipToBorough('10001')).toBe('Manhattan')
    expect(zipToBorough('10099')).toBe('Manhattan')
  })

  it('maps Manhattan 101xx ZIPs', () => {
    expect(zipToBorough('10128')).toBe('Manhattan')
  })

  it('maps Manhattan 102xx ZIPs', () => {
    expect(zipToBorough('10280')).toBe('Manhattan')
  })

  it('maps Bronx 104xx ZIPs', () => {
    expect(zipToBorough('10451')).toBe('Bronx')
  })

  it('maps Staten Island 103xx ZIPs', () => {
    expect(zipToBorough('10301')).toBe('Staten Island')
  })

  it('maps Brooklyn 112xx ZIPs', () => {
    expect(zipToBorough('11201')).toBe('Brooklyn')
  })

  it('maps Queens 113xx ZIPs', () => {
    expect(zipToBorough('11354')).toBe('Queens')
  })

  it('maps Queens 114xx ZIPs', () => {
    expect(zipToBorough('11435')).toBe('Queens')
  })

  it('maps Queens 116xx ZIPs', () => {
    expect(zipToBorough('11691')).toBe('Queens')
  })

  it('returns null for unknown ZIPs', () => {
    expect(zipToBorough('90210')).toBeNull()
    expect(zipToBorough('00000')).toBeNull()
  })

  it('returns null for undefined', () => {
    expect(zipToBorough(undefined)).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(zipToBorough('')).toBeNull()
  })

  it('returns null for short ZIP (< 3 chars)', () => {
    expect(zipToBorough('10')).toBeNull()
  })
})

describe('bestImage', () => {
  it('returns null for undefined', () => {
    expect(bestImage(undefined)).toBeNull()
  })

  it('returns null for empty array', () => {
    expect(bestImage([])).toBeNull()
  })

  it('prefers 16_9 non-fallback over others', () => {
    const images = [
      { url: 'fallback.jpg', ratio: '4_3', width: 1000 },
      { url: 'good.jpg', ratio: '16_9', width: 800, fallback: false },
      { url: 'other.jpg', ratio: '16_9', width: 600 },
    ]
    expect(bestImage(images)).toBe('good.jpg')
  })

  it('picks largest width among 16_9 non-fallback candidates', () => {
    const images = [
      { url: 'small.jpg', ratio: '16_9', width: 400, fallback: false },
      { url: 'large.jpg', ratio: '16_9', width: 1200, fallback: false },
    ]
    expect(bestImage(images)).toBe('large.jpg')
  })

  it('falls back to any image when no 16_9 non-fallback exists', () => {
    const images = [
      { url: 'only.jpg', ratio: '4_3', width: 500 },
    ]
    expect(bestImage(images)).toBe('only.jpg')
  })

  it('excludes 16_9 flagged as fallback from preferred pool', () => {
    const images = [
      { url: 'fallback-16-9.jpg', ratio: '16_9', width: 1000, fallback: true },
      { url: 'regular.jpg', ratio: '4_3', width: 300, fallback: false },
    ]
    // No non-fallback 16_9 → falls back to all images → picks largest width
    expect(bestImage(images)).toBe('fallback-16-9.jpg')
  })

  it('handles images with no width (treats as 0)', () => {
    const images = [
      { url: 'no-width.jpg', ratio: '16_9', fallback: false },
      { url: 'with-width.jpg', ratio: '16_9', width: 100, fallback: false },
    ]
    expect(bestImage(images)).toBe('with-width.jpg')
  })
})
