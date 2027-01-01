import { describe, expect, it } from 'vitest'
import { turnOf } from './swipe'

describe('releasing a dragged page', () => {
  it('turns after a long drag, to the right for the next page', () => {
    expect(turnOf(200, 200, 0, 460)).toBe(1)
    expect(turnOf(-200, -200, 0, 460)).toBe(-1)
  })
  it('turns after a short flick', () => {
    expect(turnOf(40, 40, 0.8, 460)).toBe(1)
    expect(turnOf(-40, -40, -0.8, 460)).toBe(-1)
  })
  it('turns again when the flick catches a page that is still sliding in', () => {
    expect(turnOf(100, -150, 0.9, 460)).toBe(1)
  })
  it('goes back after a short, slow drag or when thrown back', () => {
    expect(turnOf(60, 60, 0.05, 460)).toBe(0)
    expect(turnOf(200, 200, -0.8, 460)).toBe(0)
  })
})
