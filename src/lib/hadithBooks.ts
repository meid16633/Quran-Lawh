import { contentBase, getJson } from './content'
import { APP_URL } from './share'
import { arabicDigits } from './quran'
import { t } from './i18n'

/**
 * Complete books of hadith (built by scripts/build-hadith-books.mjs), read a kitab at a time from the app's own site and
 * kept on the device. Each hadith shown was found, word for word, in a second independent copy of its book.
 */
export interface Kitab {
  n: number
  title: string
  /** Hadiths shown, and hadiths in the kitab before the check. */
  count: number
  total: number
  /** The numbers of its first and last hadith (in Arabic digits). */
  first: string
  last: string
}

export interface HadithBookIndex {
  id: string
  title: string
  author: string
  numbering: string
  total: number
  kept: number
  kitabs: Kitab[]
}

/** [number it is cited by (Arabic digits, or empty), text with its chain]. */
export type BookHadith = [string, string]

export const HADITH_BOOKS = [
  { id: 'bukhari', title: t('صحيح البخاري'), sub: t('كتاب كامل، بأسانيده') },
  { id: 'muslim', title: t('صحيح مسلم'), sub: t('كتاب كامل، بأسانيده') },
] as const

const base = (id: string) => `${contentBase()}hadith/${id}/`
export const indexUrl = (id: string) => `${base(id)}index.json`
export const kitabUrl = (id: string, n: number) => `${base(id)}${n}.json`

export const loadBookIndex = (id: string) => getJson<HadithBookIndex>(indexUrl(id))
export const loadKitab = (id: string, n: number) => getJson<BookHadith[]>(kitabUrl(id, n))

const western = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))

/** A hadith number as the interface writes numbers. */
export const shownNumber = (s: string) => (s ? arabicDigits(western(s)) : s)

/** The kitab a hadith number falls in. */
export function kitabOfNumber(index: HadithBookIndex, num: number): Kitab | null {
  return index.kitabs.find((k) => k.first && western(k.first) <= num && num <= western(k.last)) ?? null
}

export function shareBookText(book: HadithBookIndex, kitab: Kitab, h: BookHadith): string {
  return t('{0}\n\n({1}، {2}{3})\n\nمن تطبيق لَوْح: {4}', h[1], book.title, kitab.title, h[0] ? `، حديث ${h[0]}` : '', APP_URL)
}

/** Downloads every kitab of a book not yet on the device. */
export async function downloadBook(index: HadithBookIndex, onProgress: (done: number, total: number) => void) {
  const urls = [indexUrl(index.id), ...index.kitabs.map((k) => kitabUrl(index.id, k.n))]
  let done = 0
  const queue = [...urls]
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      await getJson(url)
      onProgress(++done, urls.length)
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
}

export async function keptKitabs(index: HadithBookIndex): Promise<number> {
  if (typeof caches === 'undefined') return 0
  const keys = new Set((await (await caches.open('lawh-content-v1')).keys()).map((r) => r.url))
  return index.kitabs.filter((k) => keys.has(kitabUrl(index.id, k.n))).length
}
