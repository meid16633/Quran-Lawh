import { describe, expect, it } from 'vitest'
import { buildOf, shouldOffer } from './update'

describe('Android update notice', () => {
  it('reads the build number from the release notes', () => {
    expect(buildOf({ body: 'نسخة تجريبية\n\nbuild: 57' })).toBe(57)
    expect(buildOf({ body: 'نسخة تجريبية\r\n\r\nbuild: 57\r\n' })).toBe(57)
    expect(buildOf({ body: 'no number' })).toBeNull()
    expect(buildOf(null)).toBeNull()
  })
  it('offers only newer builds', () => {
    expect(shouldOffer(56, 57, null, 0)).toBe(true)
    expect(shouldOffer(57, 57, null, 0)).toBe(false)
    expect(shouldOffer(58, 57, null, 0)).toBe(false)
    expect(shouldOffer(NaN, 57, null, 0)).toBe(false)
    expect(shouldOffer(56, null, null, 0)).toBe(false)
  })
  it('waits a day after "later", but not for the next build', () => {
    const later = { build: 57, at: 1000 }
    expect(shouldOffer(56, 57, later, 2000)).toBe(false)
    expect(shouldOffer(56, 57, later, 1000 + 86_400_001)).toBe(true)
    expect(shouldOffer(56, 58, later, 2000)).toBe(true)
  })
})
