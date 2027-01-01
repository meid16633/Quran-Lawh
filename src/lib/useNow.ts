import { useEffect, useState } from 'react'
import { isRamadan } from './hijri'
import { timesFor, type DayTimes } from './prayer'
import { prayerPrefs } from './prayerPrefs'
import { useStore } from './store'
import { dayNumber } from './dates'

/** The time, updated every `ms` (on the minute by default) and whenever the app comes back to the front. */
export function useNow(ms = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    // Line up with the turn of the minute (or second), so a countdown changes when the clock does.
    const first = setTimeout(
      () => {
        tick()
        timer = setInterval(tick, ms)
      },
      ms - (Date.now() % ms),
    )
    let timer: ReturnType<typeof setInterval> | undefined
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(first)
      if (timer) clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ms])
  return now
}

/** Today's prayer times at the chosen place, the next prayer and the last one; null until a place is chosen. */
export function usePrayerTimes(ms = 60_000): { times: DayTimes | null; now: Date } {
  const prefs = useStore(prayerPrefs)
  const now = useNow(ms)
  return { times: timesFor(prefs, now, isRamadan), now }
}

/** The period of the adhkar after the prayer: the last prayer that came, as "<day>-<prayer>". */
export const prayerPeriod = (times: DayTimes | null) =>
  times ? `${dayNumber(times.current.at)}-${times.current.id}` : undefined
