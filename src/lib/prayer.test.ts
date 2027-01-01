import { describe, expect, it } from 'vitest'
import {
  countdown,
  kaabaDistance,
  methodById,
  prayerTimes,
  qiblaBearing,
  remaining,
  timesFor,
  type PrayerPrefs,
} from './prayer'
import { hijri } from './hijri'

const MADINAH = { name: 'المدينة المنورة', lat: 24.4672, lng: 39.6111 }
const CAIRO = { name: 'القاهرة', lat: 30.0444, lng: 31.2357 }
const hm = (d: Date, offsetHours: number) => {
  const t = new Date(d.getTime() + offsetHours * 3_600_000)
  return `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`
}

// Checked against adhan-js (MIT, an independent implementation of the same astronomy): across seven methods, four
// seasons, both Asr schools and latitudes from Karachi to London, no time differs by more than a minute (Dhuhr is kept
// a minute after the meridian here, as published tables do).
describe('prayer times', () => {
  it('matches the Umm al-Qura times in Madinah', () => {
    const t = prayerTimes({ y: 2027, m: 1, d: 2 }, MADINAH, methodById('umm-al-qura'))
    expect([t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map((d) => hm(d, 3))).toEqual([
      '05:42',
      '07:06',
      '12:26',
      '15:25',
      '17:45',
      '19:15',
    ])
  })

  it('lengthens Isha in Ramadan by the Umm al-Qura method', () => {
    const day = { y: 2027, m: 2, d: 15 }
    const normal = prayerTimes(day, MADINAH, methodById('umm-al-qura'))
    const ramadan = prayerTimes(day, MADINAH, methodById('umm-al-qura'), 1, true)
    expect((ramadan.isha.getTime() - normal.isha.getTime()) / 60_000).toBe(30)
  })

  it('uses the Egyptian angles in Cairo, and a later Asr for the Hanafi school', () => {
    const t = prayerTimes({ y: 2026, m: 7, d: 15 }, CAIRO, methodById('egypt'))
    const h = prayerTimes({ y: 2026, m: 7, d: 15 }, CAIRO, methodById('egypt'), 2)
    expect([t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha].map((d) => hm(d, 3))).toEqual([
      '04:21',
      '13:02',
      '16:37',
      '19:58',
      '21:29',
    ])
    expect(h.asr.getTime() - t.asr.getTime()).toBeGreaterThan(50 * 60_000)
  })

  it('still gives Fajr and Isha where the sun does not go deep enough below the horizon', () => {
    const t = prayerTimes({ y: 2026, m: 6, d: 21 }, { name: '', lat: 60, lng: 10 }, methodById('mwl'))
    expect(Number.isNaN(t.fajr.getTime()) || Number.isNaN(t.isha.getTime())).toBe(false)
    expect(t.fajr < t.sunrise && t.isha > t.maghrib).toBe(true)
  })

  it('finds the next prayer and the last one, over midnight', () => {
    const prefs: PrayerPrefs = { place: MADINAH, method: 'umm-al-qura', asr: 1, inReader: true }
    const at = (iso: string) => new Date(iso)
    expect(timesFor(prefs, at('2027-01-02T10:00:00Z'))!.next.id).toBe('asr')
    expect(timesFor(prefs, at('2027-01-02T10:00:00Z'))!.current.id).toBe('dhuhr')
    const late = timesFor(prefs, at('2027-01-02T22:00:00Z'))!
    expect(late.next.id).toBe('fajr')
    expect(late.next.at > at('2027-01-02T22:00:00Z')).toBe(true)
    expect(late.current.id).toBe('isha')
    expect(timesFor({ ...prefs, place: null })).toBeNull()
  })

  it('writes what is left in Arabic digits', () => {
    expect(remaining(80 * 60_000)).toBe('١ س ٢٠ د')
    expect(remaining(5 * 60_000 + 1)).toBe('٦ د')
    expect(countdown(3_725_000)).toBe('٠١:٠٢:٠٥')
  })

  it('points to the Kaaba', () => {
    expect(Math.round(qiblaBearing(CAIRO))).toBe(136)
    expect(Math.round(qiblaBearing(MADINAH))).toBe(176)
    expect(Math.round(kaabaDistance(MADINAH))).toBe(339)
  })
})

describe('hijri date', () => {
  it('follows Umm al-Qura and moves by the chosen days', () => {
    const d = new Date(2027, 0, 2, 12)
    const h = hijri(d, 0)!
    expect(h.month).toBe(7)
    expect(h.year).toBe(1448)
    expect(hijri(d, 1)!.day).toBe(h.day === 30 ? 1 : h.day + 1)
    expect(h.text).toContain('رجب')
  })
})

describe('alerts before the prayer', async () => {
  const { upcomingAlerts, prayerIcs } = await import('./prayerAlerts')
  const prefs: PrayerPrefs = { place: MADINAH, method: 'umm-al-qura', asr: 1, inReader: true }
  const now = new Date('2027-01-02T10:00:00Z')

  it('comes the chosen minutes before each prayer still ahead, and skips prayers turned off', () => {
    const list = upcomingAlerts(prefs, { enabled: true, before: 15, off: ['isha'] }, now, 1)
    expect(list.map((x) => x.prayer)).toEqual(['asr', 'maghrib', 'fajr', 'dhuhr', 'asr', 'maghrib'])
    expect(list.every((x) => x.prayerAt.getTime() - x.at.getTime() === 15 * 60_000)).toBe(true)
    expect(upcomingAlerts(prefs, { enabled: false, before: 15, off: [] }, now, 1)).toEqual([])
    expect(upcomingAlerts({ ...prefs, place: null }, { enabled: true, before: 15, off: [] }, now, 1)).toEqual([])
  })

  it('writes a calendar with an alert before each prayer', () => {
    const { ics } = prayerIcs(prefs, { enabled: true, before: 20, off: [] }, now)
    expect(ics.match(/BEGIN:VEVENT/g)!.length).toBeGreaterThan(140)
    expect(ics).toContain('TRIGGER:-PT20M')
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
})
