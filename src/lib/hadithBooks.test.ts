import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { type BookHadith, HADITH_BOOKS, type HadithBookIndex, kitabOfNumber } from './hadithBooks'

const read = <T>(path: string) =>
  JSON.parse(readFileSync(new URL(`../../public/content/hadith/${path}`, import.meta.url), 'utf8')) as T
const western = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))

describe('complete books of hadith', () => {
  for (const { id } of HADITH_BOOKS) {
    const index = read<HadithBookIndex>(`${id}/index.json`)

    it(`${id}: every kitab file holds what the index says`, () => {
      let sum = 0
      for (const k of index.kitabs) {
        const hadiths = read<BookHadith[]>(`${id}/${k.n}.json`)
        expect(hadiths).toHaveLength(k.count)
        expect(k.count).toBeLessThanOrEqual(k.total)
        sum += hadiths.length
        for (const [, text] of hadiths) expect(text.length).toBeGreaterThan(10)
      }
      expect(sum).toBe(index.kept)
      expect(index.kept / index.total).toBeGreaterThan(0.8)
    })

    // Abd al-Baqi's numbering of Muslim gives a repeated hadith the number it first had, so only al-Bukhari's runs on.
    it.runIf(id === 'bukhari')(`${id}: numbers run in order through the book`, () => {
      let last = 0
      for (const k of index.kitabs) {
        for (const [num] of read<BookHadith[]>(`${id}/${k.n}.json`)) {
          if (!num) continue
          expect(western(num)).toBeGreaterThanOrEqual(last)
          last = western(num)
        }
      }
    })
  }

  it('finds the kitab of a hadith number', () => {
    const index = read<HadithBookIndex>('bukhari/index.json')
    expect(kitabOfNumber(index, 1)?.title).toContain('الوحى')
    expect(kitabOfNumber(index, 8)?.title).toContain('الإيمان')
    expect(kitabOfNumber(index, 99999)).toBeNull()
  })

  it('keeps the first hadith of al-Bukhari as the book has it', () => {
    const [first] = read<BookHadith[]>('bukhari/1.json')
    expect(first[0]).toBe('١')
    expect(first[1].replace(/[\u064B-\u0652]/g, '')).toContain('إنما الأعمال بالنيات')
  })
})
