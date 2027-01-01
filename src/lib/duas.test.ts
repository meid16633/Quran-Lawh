import { describe, expect, it } from 'vitest'
import { DUA_CATEGORIES, allDuas } from '../data/duas'
import { clearedCounts, countedOnce, countsNow, doneOf, everyDhikr, periodOf, searchAdhkar } from './duas'

describe('more adhkar', () => {
  it('has a unique key, a source and either words or verses for each', () => {
    const keys = everyDhikr().map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const { dhikr: d } of allDuas()) {
      expect(d.source).toBeTruthy()
      expect([d.text, d.verses, d.passages, d.surahs].filter(Boolean).length).toBe(1)
      expect(d.times).toBeGreaterThanOrEqual(0)
    }
    expect(DUA_CATEGORIES.map((c) => c.id)).toEqual(['sleep', 'salah', 'mawaqif', 'awrad'])
  })

  it('counts per period, and after the prayer starts over at the next prayer', () => {
    const p1 = periodOf('salah', new Date(2027, 0, 2, 13), '20820-dhuhr')
    let c = countedOnce({}, 'salah', p1, 'astaghfir', 3)
    expect(countsNow(c, 'salah', p1)).toEqual({ astaghfir: 3 })
    expect(countsNow(c, 'salah', '20820-asr')).toEqual({})
    expect(periodOf('sleep', new Date(2027, 0, 2, 2))).toBe(periodOf('sleep', new Date(2027, 0, 1, 23)))
    c = clearedCounts(c, 'salah', p1)
    expect(countsNow(c, 'salah', p1)).toEqual({})
  })

  it('counts a dhikr with no set number as done once said', () => {
    const items = DUA_CATEGORIES[3].sections[0].items
    expect(doneOf(items, { kalimatan: 1, tasbih: 99 })).toBe(1)
  })

  it('finds adhkar by their words without diacritics, and by their place', () => {
    expect(searchAdhkar('الكرب').some((f) => f.key === 'mawaqif/karb/karb')).toBe(true)
    expect(searchAdhkar('اللهم افتح لي ابواب رحمتك').map((f) => f.key)).toEqual(['mawaqif/masjid/enter'])
    expect(searchAdhkar('ايه الكرسي').length).toBeGreaterThan(0)
    // Said in the morning and the evening alike: one result.
    expect(searchAdhkar('سيد الاستغفار').length).toBe(1)
  })
})
