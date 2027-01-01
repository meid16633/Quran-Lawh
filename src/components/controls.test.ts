import { describe, expect, it } from 'vitest'
import { scaleAt } from './FontSlider'
import { nextRepeat } from './MiniPlayer'

describe('text-size slider', () => {
  it('runs from the printed page at the bottom to twice the size at the top, in tenths', () => {
    expect(scaleAt(180, 180)).toBe(1)
    expect(scaleAt(0, 180)).toBe(2)
    expect(scaleAt(90, 180)).toBe(1.5)
    expect(scaleAt(170, 180)).toBe(1.1)
    expect(scaleAt(-20, 180)).toBe(2)
    expect(scaleAt(400, 180)).toBe(1)
  })
})

describe('repeat button of the small player', () => {
  it('goes from once to three times to without end, then back', () => {
    expect(nextRepeat(1)).toBe(3)
    expect(nextRepeat(3)).toBe(0)
    expect(nextRepeat(0)).toBe(1)
    // A count chosen in the player's settings goes back to once.
    expect(nextRepeat(5)).toBe(1)
  })
})
