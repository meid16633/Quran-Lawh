import type { Quran } from './quran'

// Quranic annotation marks, harakat, small high letters, tatweel and the odd thin space.
const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640\u2009]/g
const DAGGER_ALEF = '\u0670'

/** Reduce Arabic text to bare letters so the user can search without diacritics. */
export function normalize(text: string): string {
  return text
    .replace(MARKS, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/[^ء-ي ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    // The vocative is written joined in the mushaf's modern text ("ياأيها"); treat "يا أيها" the same.
    .replace(/(^| )يا (?=\S)/g, '$1يا')
}

/**
 * Uthmani spelling writes some long vowels with a dagger alef (ٱلصَّلَوٰة, ٱلسَّمَٰوَٰت, عَلَىٰ).
 * People type the modern spelling, so each verse is indexed in several readings of it, including the
 * modern (إملائي) text published with the mushaf.
 */
export function searchForms(verse: string, plain = ''): string[] {
  const forms = [normalize(verse.replaceAll(DAGGER_ALEF, ''))]
  if (plain) forms.push(normalize(plain))
  if (verse.includes(DAGGER_ALEF)) {
    const bare = verse.replace(MARKS, '')
    forms.push(normalize(bare.replaceAll(DAGGER_ALEF, 'ا')))
    forms.push(normalize(bare.replace(/[وى]\u0670/g, 'ا').replaceAll(DAGGER_ALEF, 'ا')))
  }
  return [...new Set(forms)]
}

export class SearchIndex {
  private readonly forms: string[][]
  private readonly surahNames: string[]

  constructor(private readonly quran: Quran) {
    this.forms = quran.text.map((t, i) => searchForms(t, quran.plain[i]))
    this.surahNames = quran.surahs.map((s) => normalize(s.name))
  }

  /** Ayah indexes whose text contains the query, in mushaf order; `keep` narrows them (the search filters). */
  ayahs(query: string, limit = 300, keep?: (i: number) => boolean): { results: number[]; total: number } {
    const q = normalize(query)
    const results: number[] = []
    let total = 0
    if (q.length < 2) return { results, total }
    this.forms.forEach((forms, i) => {
      if ((!keep || keep(i)) && forms.some((f) => f.includes(q))) {
        total++
        if (results.length < limit) results.push(i)
      }
    })
    return { results, total }
  }

  /** 0-based surah indexes whose name matches the query (ignoring a leading "سورة"). */
  surahs(query: string): number[] {
    const q = normalize(query).replace(/^سوره ?/, '')
    if (!q) return []
    return this.surahNames.flatMap((name, i) => (name.includes(q) || name.replace(/^ال/, '').startsWith(q) ? [i] : []))
  }

  /** Parses "2:255", "2 255" or "البقرة 255" into an ayah index. */
  reference(query: string): number | null {
    const m = query.trim().match(/^(.+?)[\s:،,]+([\d٠-٩]+)$/)
    if (!m) return null
    const ayah = toNumber(m[2])
    const surahNum = /^[\d٠-٩]+$/.test(m[1]) ? toNumber(m[1]) : (this.surahs(m[1])[0] ?? -1) + 1
    if (surahNum < 1 || surahNum > this.quran.surahs.length) return null
    if (ayah < 1 || ayah > this.quran.surahs[surahNum - 1].ayahs) return null
    return this.quran.indexOf(surahNum, ayah)
  }
}

/** Juz known by their first words. */
const JUZ_NAMES: Record<string, number> = { عم: 30, تبارك: 29, 'قد سمع': 28 }

export interface Jump {
  page?: number
  juz?: number
  /** 0-based */
  surah?: number
}

/**
 * Places a query names by number: «صفحة ٥٠» or «ص 50», «جزء ٣» or «جزء عم»; a bare number may be a page, a surah or
 * a juz, so it gives each it can be.
 */
export function jumps(query: string, pages: number, surahs: number): Jump[] {
  const raw = query.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  const num = raw.match(/(\d+)\s*$/)?.[1]
  const word = normalize(raw.replace(/\d+/g, ''))
  if (/^(?:ص|صفحه|الصفحه|p|page)$/i.test(word || raw.replace(/[\d\s]+/g, '')) && num) {
    const n = Number(num)
    return n >= 1 && n <= pages ? [{ page: n }] : []
  }
  const juz = word.match(/^(?:ج|جز|الجز)(?: (.+))?$/)
  if (juz && (num || juz[1])) {
    const n = num ? Number(num) : JUZ_NAMES[juz[1]!]
    return n >= 1 && n <= 30 ? [{ juz: n }] : []
  }
  if (/^\d+$/.test(raw)) {
    const n = Number(raw)
    const out: Jump[] = []
    if (n >= 1 && n <= pages) out.push({ page: n })
    if (n >= 1 && n <= surahs) out.push({ surah: n - 1 })
    if (n >= 1 && n <= 30) out.push({ juz: n })
    return out
  }
  return []
}

function toNumber(s: string): number {
  return Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))
}
