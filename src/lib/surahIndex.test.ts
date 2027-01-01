import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Quran, type QuranData } from './quran'
import { flipSheets, indexByJuz, matchSurahs } from './surahIndex'

const q = new Quran(JSON.parse(readFileSync(new URL('../../public/data/quran.json', import.meta.url), 'utf8')) as QuranData)

describe('index over the page', () => {
  it('lists every surah once, under the juz it begins in', () => {
    const groups = indexByJuz(q)
    expect(groups).toHaveLength(30)
    expect(groups.flatMap((g) => g.surahs)).toEqual(q.surahs.map((_, i) => i))
    expect(groups[0].surahs).toEqual([0, 1]) // al-Fatiha and al-Baqarah
    expect(groups[1].surahs).toEqual([]) // juz 2 is all al-Baqarah
    expect(groups[2].surahs).toEqual([2]) // Al Imran begins in juz 3
    expect(groups[29].surahs).toHaveLength(37) // an-Naba to an-Nas
    expect(groups[2].page).toBe(42)
  })

  it('finds surahs by name, without diacritics or "ال", and by number', () => {
    expect(matchSurahs(q, 'البقرة')).toEqual([1])
    expect(matchSurahs(q, 'بقره')).toEqual([1])
    expect(matchSurahs(q, 'سورة يس')).toEqual([35])
    expect(matchSurahs(q, '١٨')).toEqual([17])
    expect(matchSurahs(q, '115')).toEqual([])
    expect(matchSurahs(q, 'عمران')).toEqual([2])
    expect(matchSurahs(q, '')).toEqual([])
  })

  it('flips a few sheets on a far jump, none to the next page', () => {
    expect(flipSheets(50, 51)).toBe(0)
    expect(flipSheets(50, 52)).toBe(1)
    expect(flipSheets(600, 2)).toBe(3)
  })
})
