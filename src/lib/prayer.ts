import { t, locale } from './i18n'
import { arabicDigits } from './quran'
/**
 * Prayer times, worked out on the device: nothing is fetched. The sun's position comes from the US Naval Observatory's
 * "approximate solar coordinates" (public domain, good to about a minute of time for these purposes), and each
 * prayer from the sun's angle as the method of calculation sets it:
 *   - Fajr and Isha: the sun this many degrees below the horizon (or Isha a set time after Maghrib)
 *   - Sunrise and Maghrib: the sun's upper edge on the horizon (0.833° with refraction)
 *   - Dhuhr: just after the sun crosses the meridian
 *   - Asr: an object's shadow its own length (or twice it) plus its shadow at noon
 * Times are worked out in UTC and shown in the device's own time.
 */
export type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'

export const PRAYERS: PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']
/** The five prayers, without sunrise. */
export const FARD: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']

export const PRAYER_NAMES: Record<PrayerId, string> = {
  fajr: t('الفجر'),
  sunrise: t('الشروق'),
  dhuhr: t('الظهر'),
  asr: t('العصر'),
  maghrib: t('المغرب'),
  isha: t('العشاء'),
}

export type MethodId = 'umm-al-qura' | 'egypt' | 'mwl' | 'karachi' | 'isna' | 'kuwait' | 'qatar'

export interface Method {
  id: MethodId
  name: string
  fajr: number
  /** Degrees below the horizon, or minutes after Maghrib. */
  isha: { angle: number } | { minutes: number; ramadan?: number }
}

/** As each authority publishes them. */
export const METHODS: Method[] = [
  { id: 'umm-al-qura', name: t('أم القرى (السعودية)'), fajr: 18.5, isha: { minutes: 90, ramadan: 120 } },
  { id: 'egypt', name: t('الهيئة المصرية العامة للمساحة'), fajr: 19.5, isha: { angle: 17.5 } },
  { id: 'mwl', name: t('رابطة العالم الإسلامي'), fajr: 18, isha: { angle: 17 } },
  { id: 'karachi', name: t('جامعة العلوم الإسلامية بكراتشي'), fajr: 18, isha: { angle: 18 } },
  { id: 'isna', name: t('أمريكا الشمالية (ISNA)'), fajr: 15, isha: { angle: 15 } },
  { id: 'kuwait', name: t('الكويت'), fajr: 18, isha: { angle: 17.5 } },
  { id: 'qatar', name: t('قطر'), fajr: 18, isha: { minutes: 90 } },
]

export const methodById = (id: MethodId): Method => METHODS.find((m) => m.id === id) ?? METHODS[0]

export interface Place {
  lat: number
  lng: number
  /** A city's name, or empty for the device's location. */
  name: string
}

export interface PrayerPrefs {
  place: Place | null
  method: MethodId
  /** Shadow factor for Asr: 1 (the majority) or 2 (Hanafi). */
  asr: 1 | 2
  /** Show the next prayer above the mushaf page. */
  inReader: boolean
}

/** A few cities, for choosing without sharing the location. */
export const CITIES: (Place & { method: MethodId })[] = [
  { name: t('مكة المكرمة'), lat: 21.4225, lng: 39.8262, method: 'umm-al-qura' },
  { name: t('المدينة المنورة'), lat: 24.4672, lng: 39.6111, method: 'umm-al-qura' },
  { name: t('الرياض'), lat: 24.7136, lng: 46.6753, method: 'umm-al-qura' },
  { name: t('جدة'), lat: 21.4858, lng: 39.1925, method: 'umm-al-qura' },
  { name: t('الدمام'), lat: 26.4207, lng: 50.0888, method: 'umm-al-qura' },
  { name: t('الطائف'), lat: 21.2703, lng: 40.4158, method: 'umm-al-qura' },
  { name: t('تبوك'), lat: 28.3838, lng: 36.555, method: 'umm-al-qura' },
  { name: t('أبها'), lat: 18.2164, lng: 42.5053, method: 'umm-al-qura' },
  { name: t('القاهرة'), lat: 30.0444, lng: 31.2357, method: 'egypt' },
  { name: t('الإسكندرية'), lat: 31.2001, lng: 29.9187, method: 'egypt' },
  { name: t('الكويت'), lat: 29.3759, lng: 47.9774, method: 'kuwait' },
  { name: t('الدوحة'), lat: 25.2854, lng: 51.531, method: 'qatar' },
]

const RAD = Math.PI / 180
const sin = (d: number) => Math.sin(d * RAD)
const cos = (d: number) => Math.cos(d * RAD)
const tan = (d: number) => Math.tan(d * RAD)
const asin = (x: number) => Math.asin(x) / RAD
const acos = (x: number) => Math.acos(x) / RAD
const atan2 = (y: number, x: number) => Math.atan2(y, x) / RAD
const fix = (a: number, b: number) => ((a % b) + b) % b

/** The sun's declination (degrees) and the equation of time (hours) at a Julian date. */
export function sunPosition(jd: number): { decl: number; eqt: number } {
  const d = jd - 2451545.0
  const g = fix(357.529 + 0.98560028 * d, 360)
  const q = fix(280.459 + 0.98564736 * d, 360)
  const l = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360)
  const e = 23.439 - 0.00000036 * d
  const ra = fix(atan2(cos(e) * sin(l), cos(l)) / 15, 24)
  const eqt = q / 15 - ra
  return { decl: asin(sin(e) * sin(l)), eqt: eqt - 24 * Math.round(eqt / 24) }
}

const julianDay = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000 + 2440587.5

export type Times = Record<PrayerId, Date>

/**
 * The prayer times of a calendar day at a place. `ramadan` lengthens Isha where the method says so. Where the sun does
 * not go deep enough below the horizon (far north in summer), Fajr and Isha fall back to a share of the night.
 */
export function prayerTimes(
  day: { y: number; m: number; d: number },
  place: Place,
  method: Method,
  asrFactor: 1 | 2 = 1,
  ramadan = false,
): Times {
  const { lat, lng } = place
  const jd = julianDay(day.y, day.m, day.d) - lng / 360
  // In hours of local mean solar time, then moved to UTC.
  const noon = (t: number) => fix(12 - sunPosition(jd + t / 24).eqt, 24)
  const angleTime = (angle: number, t: number, before: boolean) => {
    const { decl } = sunPosition(jd + t / 24)
    const h = acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15
    return noon(t) + (before ? -h : h)
  }
  const asrTime = (t: number) => {
    const { decl } = sunPosition(jd + t / 24)
    const angle = -Math.atan(1 / (asrFactor + tan(Math.abs(lat - decl)))) / RAD
    return angleTime(angle, t, false)
  }

  let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 }
  for (let k = 0; k < 2; k++) {
    t = {
      fajr: angleTime(method.fajr, t.fajr, true),
      sunrise: angleTime(0.833, t.sunrise, true),
      dhuhr: noon(t.dhuhr),
      asr: asrTime(t.asr),
      maghrib: angleTime(0.833, t.maghrib, false),
      isha: 'angle' in method.isha ? angleTime(method.isha.angle, t.isha, false) : t.isha,
    }
  }
  if ('minutes' in method.isha) {
    t.isha = t.maghrib + ((ramadan && method.isha.ramadan) || method.isha.minutes) / 60
  }
  // Far from the equator: at most a share of the night (the "angle-based" rule).
  const night = 24 - (t.maghrib - t.sunrise)
  const fajrMax = (method.fajr / 60) * night
  if (Number.isNaN(t.fajr) || t.sunrise - t.fajr > fajrMax) t.fajr = t.sunrise - fajrMax
  if ('angle' in method.isha) {
    const ishaMax = (method.isha.angle / 60) * night
    if (Number.isNaN(t.isha) || t.isha - t.maghrib > ishaMax) t.isha = t.maghrib + ishaMax
  }
  // Dhuhr a minute after the meridian, as the published tables do.
  t.dhuhr += 1 / 60

  const base = Date.UTC(day.y, day.m - 1, day.d)
  const out = {} as Times
  for (const id of PRAYERS) {
    const utc = t[id] - lng / 15
    out[id] = new Date(Math.round((base + utc * 3_600_000) / 60_000) * 60_000)
  }
  return out
}

/** The device's calendar day of a moment. */
const localDay = (d: Date) => ({ y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() })

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)

export interface DayTimes {
  today: Times
  /** The next of the five prayers (sunrise is not one), which may be tomorrow's Fajr. */
  next: { id: PrayerId; at: Date }
  /** The last of the five that has come, which may be yesterday's Isha. */
  current: { id: PrayerId; at: Date }
}

export function timesFor(
  prefs: PrayerPrefs,
  now = new Date(),
  isRamadan: (d: Date) => boolean = () => false,
): DayTimes | null {
  if (!prefs.place) return null
  const method = methodById(prefs.method)
  const on = (d: Date) => prayerTimes(localDay(d), prefs.place!, method, prefs.asr, isRamadan(d))
  const today = on(now)
  const nextId = FARD.find((id) => today[id] > now)
  const next = nextId ? { id: nextId, at: today[nextId] } : { id: 'fajr' as const, at: on(addDays(now, 1)).fajr }
  const pastId = [...FARD].reverse().find((id) => today[id] <= now)
  const current = pastId ? { id: pastId, at: today[pastId] } : { id: 'isha' as const, at: on(addDays(now, -1)).isha }
  return { today, next, current }
}

/** «٣:٠٥ م» in the device's clock. */
export function clock(d: Date): string {
  return d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
}

/** «١ س ٢٠ د», or «٢٠ د», or «أقل من دقيقة». */
export function remaining(ms: number): string {
  const minutes = Math.ceil(ms / 60_000)
  if (minutes < 1) return t('أقل من دقيقة')
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const n = (x: number) => x.toLocaleString(locale)
  return h ? (m ? t('{0} س {1} د', n(h), n(m)) : t('{0} س', n(h))) : t('{0} د', n(m))
}

/** «٠١:٢٠:٠٥» */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const p = (x: number) => String(x).padStart(2, '0')
  return arabicDigits(`${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`)
}

/** The Kaaba. */
export const KAABA = { lat: 21.422487, lng: 39.826206 }

/** Direction of the Kaaba from a place, in degrees clockwise from true north (great circle). */
export function qiblaBearing(place: { lat: number; lng: number }): number {
  const dl = KAABA.lng - place.lng
  const y = sin(dl)
  const x = cos(place.lat) * tan(KAABA.lat) - sin(place.lat) * cos(dl)
  return fix(atan2(y, x), 360)
}

/** Great-circle distance to the Kaaba in km. */
export function kaabaDistance(place: { lat: number; lng: number }): number {
  const a =
    sin((KAABA.lat - place.lat) / 2) ** 2 + cos(place.lat) * cos(KAABA.lat) * sin((KAABA.lng - place.lng) / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
