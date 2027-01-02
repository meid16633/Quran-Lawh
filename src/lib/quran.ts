import { lang } from './i18n'

export interface Surah {
  name: string
  tname: string
  meccan: boolean
  ayahs: number
}

export interface QuranData {
  version: number
  source: { text: string; meta: string }
  surahs: Surah[]
  /** Verse text, all 6236 ayahs in mushaf order. Indexes into this array are "ayah indexes". */
  text: string[]
  /** The same verses in modern (إملائي) spelling, without diacritics, for search. */
  plain: string[]
  /** First ayah index of each page / juz / hizb quarter. */
  pages: number[]
  juz: number[]
  hizbQuarters: number[]
  sajdas: number[]
  /** Another riwaya (public/content/editions): its id and name, and its basmala as written in it. */
  id?: string
  name?: string
  basmala?: string
  /** The basmala is al-Fatiha's first ayah in this riwaya's counting (as in Hafs). */
  basmalaCounted?: boolean
}

/** Where the lines of the printed mushaf break (public/data/lines.json, built by scripts/build-lines.mjs). */
export interface LineData {
  /** Per ayah: the line it starts on, then the index of the first word of each further line. */
  ayahs: number[][]
  /** Per page: [line, 0-based surah, 1 for the basmala or 0 for the surah name]. */
  heads: Record<string, [number, number, 0 | 1][]>
  /** [page, line] of the short lines set in the middle. */
  middle: [number, number][]
}

/** Part of an ayah on one line: words [from, to). */
export interface Piece {
  ayah: number
  from: number
  to: number
  /** The ayah ends here, with its number. */
  end: boolean
}

export type Line =
  | { kind: 'surah'; surah: number }
  | { kind: 'basmala'; surah: number }
  | { kind: 'text'; pieces: Piece[]; middle: boolean }

/** Index of the last element of a sorted array that is <= value. */
function floorIndex(sorted: number[], value: number): number {
  let lo = 0
  let hi = sorted.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (sorted[mid] <= value) lo = mid
    else hi = mid - 1
  }
  return lo
}

export class Quran {
  readonly surahs: Surah[]
  readonly text: string[]
  readonly plain: string[]
  readonly surahStarts: number[]
  readonly pageCount: number

  constructor(
    private readonly data: QuranData,
    private readonly lineData: LineData | null = null,
  ) {
    this.surahs = data.surahs
    this.text = data.text
    this.plain = data.plain
    this.pageCount = data.pages.length
    let start = 0
    this.surahStarts = data.surahs.map((s) => {
      const at = start
      start += s.ayahs
      return at
    })
  }

  get source() {
    return this.data.source
  }

  /** The riwaya shown, when it is not the Hafs text of the app. */
  get edition(): { id: string; name: string } | null {
    return this.data.id ? { id: this.data.id, name: this.data.name ?? '' } : null
  }

  /** The basmala as written in this text. */
  get basmala(): string {
    return this.data.basmala ?? this.text[0]
  }

  /** Al-Fatiha's first ayah is the basmala itself (so it is not written again above it). */
  get basmalaCounted(): boolean {
    return this.data.basmalaCounted ?? true
  }

  /** 0-based surah index of an ayah index. */
  surahOf(i: number): number {
    return floorIndex(this.surahStarts, i)
  }

  /** 1-based ayah number within its surah. */
  ayahNo(i: number): number {
    return i - this.surahStarts[this.surahOf(i)] + 1
  }

  /** Ayah index from a 1-based surah and ayah number. */
  indexOf(surah: number, ayah: number): number {
    return this.surahStarts[surah - 1] + ayah - 1
  }

  /** 1-based page number. */
  pageOf(i: number): number {
    return floorIndex(this.data.pages, i) + 1
  }

  /** 1-based juz number. */
  juzOf(i: number): number {
    return floorIndex(this.data.juz, i) + 1
  }

  /** 1-based hizb quarter number (1..240). */
  hizbQuarterOf(i: number): number {
    return floorIndex(this.data.hizbQuarters, i) + 1
  }

  /** First ayah index of a 1-based hizb quarter. */
  hizbQuarterStart(quarter: number): number {
    return this.data.hizbQuarters[quarter - 1]
  }

  juzStart(juz: number): number {
    return this.data.juz[juz - 1]
  }

  /** Ayah indexes shown on a 1-based page, as [first, end) */
  pageRange(page: number): [number, number] {
    const first = this.data.pages[page - 1]
    const end = page < this.pageCount ? this.data.pages[page] : this.text.length
    return [first, end]
  }

  get hasLines(): boolean {
    return this.lineData !== null
  }

  /** The lines of a page as printed: 15, or 8 on the first two pages. */
  lines(page: number): Line[] {
    const d = this.lineData!
    const out: Line[] = []
    for (const [line, surah, basmala] of d.heads[page] ?? []) out[line - 1] = { kind: basmala ? 'basmala' : 'surah', surah }
    const [first, end] = this.pageRange(page)
    for (let i = first; i < end; i++) {
      const [start, ...breaks] = d.ayahs[i]
      const count = this.text[i].split(' ').length
      for (let k = 0; k <= breaks.length; k++) {
        const at = start - 1 + k
        const line = (out[at] ??= {
          kind: 'text',
          pieces: [],
          middle: page <= 2 || d.middle.some(([p, l]) => p === page && l === at + 1),
        })
        if (line.kind !== 'text') throw new Error(`page ${page}: line ${at + 1} is used twice`)
        line.pieces.push({
          ayah: i,
          from: k ? breaks[k - 1] : 0,
          to: breaks[k] ?? count,
          end: k === breaks.length,
        })
      }
    }
    return out
  }

  isSajda(i: number): boolean {
    return this.data.sajdas.includes(i)
  }
}

export async function loadQuran(): Promise<Quran> {
  const res = await fetch('data/quran.json')
  if (!res.ok) throw new Error(`failed to load Quran data (${res.status})`)
  // Without the line data the pages still work, as flowing text.
  const lines = fetch('data/lines.json').then((r) => (r.ok ? (r.json() as Promise<LineData>) : null), () => null)
  return new Quran((await res.json()) as QuranData, await lines)
}

const DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Digits of the Quran itself (ayah numbers, the page number in its medallion): always Arabic-Indic. */
export function mushafDigits(n: number | string): string {
  return String(n).replace(/\d/g, (d) => DIGITS[Number(d)])
}

/** Numbers in the interface: Arabic-Indic digits in Arabic, the language's own elsewhere. */
export function arabicDigits(n: number | string): string {
  return lang === 'ar' ? mushafDigits(n) : String(n)
}

/** A 1-based hizb quarter (1..240) the way printed mushafs name it: الحزب ٢١، ربع الحزب ٢١، … */
export function hizbLabel(quarter: number): string {
  const part = ['', 'ربع ', 'نصف ', 'ثلاثة أرباع '][(quarter - 1) % 4]
  return `${part}الحزب ${arabicDigits(Math.ceil(quarter / 4))}`
}
