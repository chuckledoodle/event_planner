import { describe, it, expect } from 'vitest'
import { stripHtml } from '../lib/nyc-events'

describe('stripHtml', () => {
  it('removes basic HTML tags', () => {
    expect(stripHtml('<p>Hello world</p>')).toBe('Hello world')
  })

  it('removes nested tags', () => {
    expect(stripHtml('<div><p><strong>Hello</strong></p></div>')).toBe('Hello')
  })

  it('decodes &amp;', () => {
    expect(stripHtml('Jazz &amp; Blues')).toBe('Jazz & Blues')
  })

  it('decodes &nbsp; to space', () => {
    expect(stripHtml('Hello&nbsp;World')).toBe('Hello World')
  })

  it('decodes curly quotes', () => {
    expect(stripHtml('&ldquo;Hello&rdquo;')).toBe('"Hello"')
    expect(stripHtml('&lsquo;Hi&rsquo;')).toBe("'Hi'")
  })

  it('decodes dashes', () => {
    expect(stripHtml('10&ndash;11am')).toBe('10–11am')
    expect(stripHtml('A&mdash;B')).toBe('A—B')
  })

  it('decodes &hellip;', () => {
    expect(stripHtml('More&hellip;')).toBe('More...')
  })

  it('decodes numeric entities', () => {
    expect(stripHtml('&#65;')).toBe('A')
  })

  it('collapses multiple spaces', () => {
    expect(stripHtml('<p>  Too   many   spaces  </p>')).toBe('Too many spaces')
  })

  it('returns plain text unchanged', () => {
    expect(stripHtml('No HTML here')).toBe('No HTML here')
  })

  it('handles empty string', () => {
    expect(stripHtml('')).toBe('')
  })
})
