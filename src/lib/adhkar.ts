import { ADHKAR_DAILY, type Dhikr, type When } from '../data/adhkar'
import { dayNumber } from './dates'
import { createStore } from './store'

const HOUR = 3_600_000
/** The evening's adhkar can be finished after midnight: the day turns at this hour. */
const DAY_STARTS = 3
/** From this hour on (around the afternoon prayer) the evening's adhkar are offered. */
const EVENING_STARTS = 15

export interface AdhkarState {
  day: number
  morning: Record<string, number>
  evening: Record<string, number>
}

export const adhkarState = createStore<AdhkarState>('lawh:adhkar', { day: 0, morning: {}, evening: {} })

export const adhkarDay = (now = new Date()) => dayNumber(new Date(now.getTime() - DAY_STARTS * HOUR))

export function whenNow(now = new Date()): When {
  const h = now.getHours()
  return h >= DAY_STARTS && h < EVENING_STARTS ? 'morning' : 'evening'
}

export const listFor = (when: When): Dhikr[] => ADHKAR_DAILY.filter((d) => !d.when || d.when === when)

/** What was counted today; yesterday's counts are void. */
export const countsToday = (s: AdhkarState, when: When, now = new Date()): Record<string, number> =>
  s.day === adhkarDay(now) ? s[when] : {}

export function doneToday(s: AdhkarState, when: When, now = new Date()): number {
  const counts = countsToday(s, when, now)
  return listFor(when).filter((d) => (counts[d.id] ?? 0) >= d.times).length
}

/** The state after `id` was said once more (or starts over). */
export function counted(s: AdhkarState, when: When, id: string, to: number, now = new Date()): AdhkarState {
  const day = adhkarDay(now)
  const base = s.day === day ? s : { day, morning: {}, evening: {} }
  return { ...base, [when]: { ...base[when], [id]: to } }
}

export function cleared(s: AdhkarState, when: When, now = new Date()): AdhkarState {
  const day = adhkarDay(now)
  return s.day === day ? { ...s, [when]: {} } : { day, morning: {}, evening: {} }
}
