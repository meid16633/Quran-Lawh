import { describe, expect, it } from 'vitest'
import { largest } from './fit'

describe('largest', () => {
  it('finds the largest value that fits', () => {
    const v = largest(13, 42, 0.1, (s) => s <= 25.37)!
    expect(v).toBeLessThanOrEqual(25.37)
    expect(v).toBeGreaterThan(25.26)
  })
  it('stops at the upper limit', () => {
    expect(largest(13, 42, 0.1, () => true)).toBe(42)
  })
  it('reports when nothing fits', () => {
    expect(largest(13, 42, 0.1, () => false)).toBeNull()
  })
  it('finds the same value from any starting guess, with few checks from a good one', () => {
    for (const guess of [5, 13, 20, 25, 25.5, 30, 42, 99]) {
      const v = largest(13, 42, 0.1, (s) => s <= 25.37, guess)!
      expect(v).toBeLessThanOrEqual(25.37)
      expect(v).toBeGreaterThan(25.26)
    }
    let checks = 0
    largest(13, 42, 0.15, (s) => (checks++, s <= 25.37), 25)
    expect(checks).toBeLessThanOrEqual(5)
  })
})
