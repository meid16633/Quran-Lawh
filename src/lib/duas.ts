import { ADHKAR_DAILY, type Dhikr, type When } from '../data/adhkar'
import { allDuas, type CategoryId, type DuaCategory, type DuaSection } from '../data/duas'
import { adhkarDay } from './adhkar'
import { normalize } from './search'
import { createStore } from './store'
import { t } from './i18n'

/** Starred adhkar, by key («morning/mulk», «mawaqif/karb/karb»), the latest first. */
export const favourites = createStore<string[]>('lawh:adhkar-fav', [])

export function toggleFavourite(key: string) {
  favourites.set((list) => (list.includes(key) ? list.filter((k) => k !== key) : [key, ...list]))
}

/**
 * Counts of the counted categories. Each category's counts belong to a period: the day for sleep and the awrad, and for
 * the adhkar after the prayer the prayer that came last (so they start over at every prayer).
 */
export type Counts = Partial<Record<CategoryId, { period: string; n: Record<string, number> }>>

export const duaCounts = createStore<Counts>('lawh:dua-counts', {})

/** `prayer` is the last prayer that came ("<day>-<prayer>"), when prayer times are set. */
export function periodOf(category: CategoryId, now = new Date(), prayer?: string): string {
  return category === 'salah' && prayer ? prayer : String(adhkarDay(now))
}

export function countsNow(c: Counts, category: CategoryId, period: string): Record<string, number> {
  const entry = c[category]
  return entry && entry.period === period ? entry.n : {}
}

export function countedOnce(c: Counts, category: CategoryId, period: string, id: string, to: number): Counts {
  return { ...c, [category]: { period, n: { ...countsNow(c, category, period), [id]: to } } }
}

export function clearedCounts(c: Counts, category: CategoryId, period: string): Counts {
  return { ...c, [category]: { period, n: {} } }
}

/** How many of a list are done (a dhikr with no set number counts once it was said at all). */
export function doneOf(items: Dhikr[], counts: Record<string, number>): number {
  return items.filter((d) => (counts[d.id] ?? 0) >= Math.max(1, d.times)).length
}

export interface Found {
  key: string
  /** Where it opens: «adhkar/morning», «adhkar/sleep»… */
  route: string
  place: string
  dhikr: Dhikr
}

const WHEN_NAMES: Record<When, string> = { morning: t('أذكار الصباح'), evening: t('أذكار المساء') }

/** Every dhikr in the app with a key, where it opens and the name of its place. */
export function everyDhikr(): Found[] {
  const daily = ADHKAR_DAILY.flatMap((d) =>
    (d.when ? [d.when] : (['morning', 'evening'] as const)).map((when) => ({
      key: `${when}/${d.id}`,
      route: `adhkar/${when}`,
      place: WHEN_NAMES[when],
      dhikr: d,
    })),
  )
  const more = allDuas().map(({ key, category, section, dhikr }) => ({
    key,
    route: `adhkar/${category.id}`,
    place: placeName(category, section),
    dhikr,
  }))
  return [...daily, ...more]
}

const placeName = (c: DuaCategory, s: DuaSection) => (s.title ? `${c.title} • ${s.title}` : c.title)

let index: { found: Found; text: string }[] | null = null

/** Adhkar whose words, title, note or place hold the query (without diacritics). Verses are found by their title. */
export function searchAdhkar(query: string): Found[] {
  const q = normalize(query)
  if (q.length < 2) return []
  index ??= everyDhikr().map((found) => ({
    found,
    text: normalize([found.dhikr.text, found.dhikr.title, found.dhikr.note, found.place].filter(Boolean).join(' ')),
  }))
  const seen = new Set<string>()
  return index
    .filter(({ text }) => text.includes(q))
    .map(({ found }) => found)
    .filter((f) => {
      // The same dhikr said morning and evening is one result.
      const same = `${f.dhikr.text ?? f.dhikr.title}`
      if (seen.has(same)) return false
      seen.add(same)
      return true
    })
}

export const findByKey = (key: string): Found | undefined => everyDhikr().find((f) => f.key === key)
