import type { Quran } from './quran'
import { normalize } from './search'

export interface JuzGroup {
  /** 1-based juz number. */
  juz: number
  /** Page the juz starts on. */
  page: number
  /** 0-based indexes of the surahs that begin in this juz. */
  surahs: number[]
}

/** The surahs under the juz each one begins in, for the index shown over the page. */
export function indexByJuz(q: Quran): JuzGroup[] {
  const groups: JuzGroup[] = Array.from({ length: 30 }, (_, j) => ({ juz: j + 1, page: q.pageOf(q.juzStart(j + 1)), surahs: [] }))
  q.surahStarts.forEach((start, s) => groups[q.juzOf(start) - 1].surahs.push(s))
  return groups
}

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

/** Surahs whose name (without diacritics, with or without "ال" and "سورة") or number matches what was typed. */
export function matchSurahs(q: Quran, query: string): number[] {
  const typed = digits(query.trim())
  if (/^\d+$/.test(typed)) {
    const n = Number(typed)
    return n >= 1 && n <= q.surahs.length ? [n - 1] : []
  }
  const want = normalize(typed).replace(/^سوره ?/, '')
  if (!want) return []
  const bare = want.replace(/^ال/, '')
  return q.surahs.flatMap((s, i) => {
    const name = normalize(s.name)
    return name.includes(want) || name.replace(/^ال/, '').startsWith(bare) ? [i] : []
  })
}

/** How many sheets fly past when the reader jumps from one page to a far one: a few, whatever the distance. */
export function flipSheets(from: number, to: number): number {
  return Math.max(0, Math.min(3, Math.abs(to - from) - 1))
}
