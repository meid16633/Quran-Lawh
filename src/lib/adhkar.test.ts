import { describe, expect, it } from 'vitest'
import { ADHKAR_DAILY } from '../data/adhkar'
import { type AdhkarState, cleared, counted, countsToday, doneToday, listFor, whenNow } from './adhkar'

const at = (day: number, hour: number) => new Date(2027, 0, day, hour)
const empty: AdhkarState = { day: 0, morning: {}, evening: {} }

describe('adhkar', () => {
  it('offers the morning from before dawn to the afternoon, then the evening', () => {
    expect([2, 4, 14, 15, 23].map((h) => whenNow(at(5, h)))).toEqual(['evening', 'morning', 'morning', 'evening', 'evening'])
  })

  it('has each dhikr once in a list', () => {
    for (const when of ['morning', 'evening'] as const) {
      const ids = listFor(when).map((d) => d.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
    expect(ADHKAR_DAILY.every((d) => d.times > 0 && d.source && Boolean(d.text) !== Boolean(d.verses))).toBe(true)
  })

  it('counts morning and evening apart, through midnight, and starts over the next day', () => {
    let s = counted(empty, 'evening', 'kursi', 1, at(5, 22))
    expect(doneToday(s, 'evening', at(6, 1))).toBe(1)
    expect(doneToday(s, 'morning', at(5, 22))).toBe(0)
    s = counted(s, 'evening', 'ikhlas', 2, at(6, 1))
    expect(doneToday(s, 'evening', at(6, 1))).toBe(1)
    expect(countsToday(s, 'evening', at(6, 5))).toEqual({})
    expect(counted(s, 'morning', 'kursi', 1, at(6, 5)).evening).toEqual({})
  })

  it('clears one list only', () => {
    const s = counted(counted(empty, 'morning', 'kursi', 1, at(5, 6)), 'evening', 'kursi', 1, at(5, 18))
    expect(cleared(s, 'evening', at(5, 18))).toMatchObject({ morning: { kursi: 1 }, evening: {} })
  })
})
