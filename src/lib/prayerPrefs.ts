import type { PrayerPrefs } from './prayer'
import { createStore } from './store'

/** Kept on the device only (not in the online copy): the place is the user's location. */
export const prayerPrefs = createStore<PrayerPrefs>('lawh:prayer', {
  place: null,
  method: 'umm-al-qura',
  asr: 1,
  inReader: true,
})
