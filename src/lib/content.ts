import { Capacitor } from '@capacitor/core'
import { BOOKS, type Book, TRANSLATIONS, type Translation } from '../data/books'
import { APP_URL } from './share'

/**
 * Books read on demand (more tafsirs, asbab al-nuzul, i'rab, translations). They are too large to ship inside the app,
 * so they live on the app's own site next to it (public/content/), and each surah is fetched the first time it is
 * opened and then kept on the device in Cache Storage. A whole book can also be downloaded ahead for offline reading.
 * Nothing is sent but the request for the file itself, to the same site the app is installed from.
 */
const CACHE = 'lawh-content-v1'

/** The Android app carries no copy of these files, so it reads them from the web app's site. */
export function contentBase(): string {
  return Capacitor.isNativePlatform() ? `${APP_URL}content/` : new URL('content/', document.baseURI).href
}

export const bookUrl = (book: Book, surah: number) => `${contentBase()}tafsir/${book.id}/${surah}.json`
export const translationUrl = (t: Translation) => `${contentBase()}translation/${t.id}.json`

const supported = () => typeof caches !== 'undefined'

/** Reads a file, from the device when it was kept, otherwise from the site (and keeps it). */
export async function getJson<T>(url: string): Promise<T> {
  if (supported()) {
    try {
      const hit = await (await caches.open(CACHE)).match(url)
      if (hit) return (await hit.json()) as T
    } catch {
      // fall through to the network
    }
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const body = await res.text()
  if (supported()) {
    try {
      await (await caches.open(CACHE)).put(url, new Response(body, { headers: { 'Content-Type': 'application/json' } }))
    } catch {
      // not kept (storage full or private mode); still shown
    }
  }
  return JSON.parse(body) as T
}

/** One surah of a book: [first ayah, last ayah, text], 1-based, in order. */
export type Passage = [number, number, string]

const surahs = new Map<string, Promise<Passage[]>>()

export function loadPassages(book: Book, surah: number): Promise<Passage[]> {
  const key = `${book.id}/${surah}`
  let p = surahs.get(key)
  if (!p) {
    p = getJson<Passage[]>(bookUrl(book, surah)).catch((e) => {
      surahs.delete(key)
      throw e
    })
    surahs.set(key, p)
  }
  return p
}

export interface Found {
  passage: Passage
  /** The ayah has no words of its own in this book; the passage shown is the nearest one before it. */
  nearest: boolean
}

/**
 * The passage that speaks of ayah `ayah`. In a full tafsir an ayah without its own entry was explained together with
 * the ones before it, so the nearest earlier passage of the surah is offered (and marked as such). Books that speak
 * only of some ayahs (asbab al-nuzul, i'rab) return null for the others.
 */
export function passageFor(passages: Passage[], ayah: number, full: boolean): Found | null {
  const exact = passages.find(([a, b]) => a <= ayah && ayah <= b)
  if (exact) return { passage: exact, nearest: false }
  if (!full) return null
  const before = passages.filter(([, b]) => b < ayah).pop()
  return before ? { passage: before, nearest: true } : null
}

const translations = new Map<string, Promise<string[]>>()

export function loadTranslation(t: Translation): Promise<string[]> {
  let p = translations.get(t.id)
  if (!p) {
    p = getJson<string[]>(translationUrl(t)).catch((e) => {
      translations.delete(t.id)
      throw e
    })
    translations.set(t.id, p)
  }
  return p
}

/** Editors' notes in the printed tafsirs are written [[like this]]; they are shown apart, in smaller type. */
export function splitNotes(text: string): { text: string; note: boolean }[] {
  const out: { text: string; note: boolean }[] = []
  const re = /\[\[([\s\S]*?)\]\]/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), note: false })
    out.push({ text: m[1], note: true })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), note: false })
  return out
}

/** The files of one book or translation, for downloading it whole. */
export function filesOf(item: Book | Translation): string[] {
  return 'slug' in item
    ? Array.from({ length: 114 }, (_, s) => bookUrl(item, s + 1))
    : [translationUrl(item)]
}

export async function keptCount(item: Book | Translation): Promise<number> {
  if (!supported()) return 0
  const keys = new Set((await (await caches.open(CACHE)).keys()).map((r) => r.url))
  return filesOf(item).filter((u) => keys.has(u)).length
}

/** Downloads every file of a book not yet on the device, a few at a time. */
export async function downloadItem(
  item: Book | Translation,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
) {
  const cache = await caches.open(CACHE)
  const urls = filesOf(item)
  const queue = [...urls]
  let done = 0
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      if (signal?.aborted) throw new DOMException('aborted', 'AbortError')
      if (!(await cache.match(url))) {
        const res = await fetch(url, { signal })
        if (!res.ok) throw new Error(`${res.status} ${url}`)
        await cache.put(url, new Response(await res.text(), { headers: { 'Content-Type': 'application/json' } }))
      }
      onProgress(++done, urls.length)
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
}

export async function deleteItem(item: Book | Translation) {
  const cache = await caches.open(CACHE)
  await Promise.all(filesOf(item).map((u) => cache.delete(u)))
  surahs.forEach((_, key) => key.startsWith(`${'slug' in item ? item.id : '-'}/`) && surahs.delete(key))
  if (!('slug' in item)) translations.delete(item.id)
}

export const bookById = (id: string) => BOOKS.find((b) => b.id === id)
export const translationById = (id: string) => TRANSLATIONS.find((t) => t.id === id)
