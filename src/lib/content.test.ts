import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }))

import { BOOKS, TRANSLATIONS } from '../data/books'
import { type Passage, passageFor, splitNotes } from './content'
import type { HadithBook } from './hadith'
import { GROUPS, RECITERS } from './reciters'

const pub = (f: string) => new URL(`../../public/${f}`, import.meta.url)
const read = <T>(f: string) => JSON.parse(readFileSync(pub(f), 'utf8')) as T
const quran = read<{ surahs: { ayahs: number }[] }>('data/quran.json')

describe('books read on demand', () => {
  it('have every surah, with passages in order inside the surah', () => {
    for (const b of BOOKS) {
      let covered = 0
      quran.surahs.forEach((s, si) => {
        const file = `content/tafsir/${b.id}/${si + 1}.json`
        expect(existsSync(pub(file)), file).toBe(true)
        const g = read<Passage[]>(file)
        let last = 0
        for (const [a, z, text] of g) {
          expect(a).toBeGreaterThan(last)
          expect(z).toBeGreaterThanOrEqual(a)
          expect(z).toBeLessThanOrEqual(s.ayahs)
          expect(text.length).toBeGreaterThan(0)
          covered += z - a + 1
          last = z
        }
      })
      if (b.full) expect(covered / 6236, b.id).toBeGreaterThan(0.95)
    }
  })

  it('give al-Sa`di on Al-Ikhlas and al-Wahidi on its cause', () => {
    const saadi = read<Passage[]>('content/tafsir/saadi/112.json')
    expect(passageFor(saadi, 1, true)?.passage[2]).toContain('الأحدية')
    const wahidi = read<Passage[]>('content/tafsir/wahidi/112.json')
    expect(passageFor(wahidi, 1, false)?.passage[2]).toMatch(/المشركين|اليهود|انسب|نسب/)
  })

  it('has translations for every ayah', () => {
    for (const t of TRANSLATIONS) {
      const text = read<string[]>(`content/translation/${t.id}.json`)
      expect(text).toHaveLength(6236)
      expect(text.every((x) => x.length > 0)).toBe(true)
    }
    expect(read<string[]>('content/translation/en.json')[0]).toBe(
      'In the name of Allah, the Entirely Merciful, the Especially Merciful',
    )
  })
})

describe('passageFor', () => {
  const g: Passage[] = [
    [1, 2, 'a'],
    [4, 4, 'b'],
  ]
  it('finds the passage covering an ayah', () => {
    expect(passageFor(g, 2, true)).toEqual({ passage: g[0], nearest: false })
  })
  it('offers the passage before for a full tafsir, and nothing for a partial book', () => {
    expect(passageFor(g, 3, true)).toEqual({ passage: g[0], nearest: true })
    expect(passageFor(g, 3, false)).toBeNull()
    expect(passageFor([[5, 6, 'c']], 2, true)).toBeNull()
  })
})

describe('splitNotes', () => {
  it('sets apart editors’ notes', () => {
    expect(splitNotes('قال [[في المطبوعة: كذا]] وهو')).toEqual([
      { text: 'قال ', note: false },
      { text: 'في المطبوعة: كذا', note: true },
      { text: ' وهو', note: false },
    ])
  })
})

describe('reciters', () => {
  it('have unique ids and folders, each in a known kind of recitation', () => {
    const kinds = new Set(GROUPS.map(([g]) => g))
    expect(new Set(RECITERS.map((r) => r.id)).size).toBe(RECITERS.length)
    expect(new Set(RECITERS.map((r) => r.folder)).size).toBe(RECITERS.length)
    for (const r of RECITERS) {
      expect(r.groups.length).toBeGreaterThan(0)
      for (const g of r.groups) expect(kinds.has(g)).toBe(true)
    }
    // Every kind has someone in it, and the reciters of earlier versions keep their ids.
    for (const [g] of GROUPS) expect(RECITERS.some((r) => r.groups.includes(g))).toBe(true)
    for (const id of ['alafasy', 'husary', 'husary-muallim', 'minshawy', 'abdulbasit', 'sudais', 'shuraym', 'muaiqly', 'dussary', 'ayyoub', 'hudhaify', 'ghamadi'])
      expect(RECITERS.some((r) => r.id === id)).toBe(true)
  })
})

describe('hadith', () => {
  const data = read<HadithBook>('data/hadith.json')
  it('has checked hadiths with their source and explanation', () => {
    expect(data.hadiths.length).toBeGreaterThanOrEqual(10)
    for (const h of data.hadiths) {
      expect(h.source).toMatch(/^رواه /)
      expect(h.title.length).toBeGreaterThan(2)
      expect(h.sharh.length).toBeGreaterThan(0)
      expect(h.sharh.join(' ')).not.toMatch(/PageV|ms\d/)
    }
    const h3 = data.hadiths.find((h) => h.n === 3)!
    expect(h3.text).toContain('بُنِيَ الْإِسْلَامُ عَلَى خَمْسٍ')
    expect(h3.source).toBe('رواه البخاري ومسلم')
  })
})
