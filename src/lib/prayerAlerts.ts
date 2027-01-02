import { Capacitor } from '@capacitor/core'
import { isRamadan } from './hijri'
import { fold } from './periodic'
import { FARD, PRAYER_NAMES, clock, methodById, prayerTimes, type PrayerId, type PrayerPrefs } from './prayer'
import { createStore } from './store'
import { t, locale } from './i18n'

export interface PrayerAlerts {
  enabled: boolean
  /** Minutes before each prayer. */
  before: number
  /** Prayers left without an alert. */
  off: PrayerId[]
}

export const prayerAlerts = createStore<PrayerAlerts>('lawh:prayer-alerts', { enabled: false, before: 15, off: [] })

export const BEFORE_CHOICES = [5, 10, 15, 20, 30, 45, 60]

export interface Alert {
  prayer: PrayerId
  /** When the alert shows. */
  at: Date
  /** When the prayer comes. */
  prayerAt: Date
}

/** The alerts of the coming `days` days that are still ahead of `now`. */
export function upcomingAlerts(prefs: PrayerPrefs, a: PrayerAlerts, now: Date, days: number): Alert[] {
  if (!prefs.place || !a.enabled) return []
  const method = methodById(prefs.method)
  const out: Alert[] = []
  for (let k = 0; k <= days; k++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, 12)
    const t = prayerTimes(
      { y: day.getFullYear(), m: day.getMonth() + 1, d: day.getDate() },
      prefs.place,
      method,
      prefs.asr,
      isRamadan(day),
    )
    for (const id of FARD) {
      if (a.off.includes(id)) continue
      const at = new Date(t[id].getTime() - a.before * 60_000)
      if (at > now) out.push({ prayer: id, at, prayerAt: t[id] })
    }
  }
  return out
}

export const alertTitle = (x: Alert, before: number) =>
  t('{0} بعد {1} {2}', PRAYER_NAMES[x.prayer], before.toLocaleString(locale), before <= 10 ? t('دقائق') : t('دقيقة'))
export const alertBody = (x: Alert) => t('يؤذن {0}', clock(x.prayerAt))

// ---- Android: local notifications ----

/** Notifications need the Android app: an iPhone web app cannot wake itself up. */
export const alertsAvailable = () => Capacitor.isNativePlatform()

const FIRST_ID = 3000
/** Seven days ahead; topped up whenever the app comes to the foreground. */
const DAYS = 7
const MAX = (DAYS + 1) * 5

/**
 * Replaces the scheduled alerts with fresh ones (or cancels them). Returns false if notifications are not allowed.
 * `ask`: the user just turned them on, so Android may ask once for exact alarms (otherwise an alert can come a few
 * minutes late); when the app only tops them up, it uses exact alarms only if they were allowed.
 */
export async function applyPrayerAlerts(prefs: PrayerPrefs, a: PrayerAlerts, ask = false): Promise<boolean> {
  if (!alertsAvailable()) return false
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.cancel({ notifications: Array.from({ length: MAX }, (_, k) => ({ id: FIRST_ID + k })) })
  if (!a.enabled || !prefs.place) return true
  let perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions()
  if (perm.display !== 'granted') return false
  await LocalNotifications.createChannel({ id: 'lawh-prayer', name: t('قبل الصلاة'), importance: 4, visibility: 1 })
  const exact =
    ask || (await LocalNotifications.checkExactNotificationSetting().catch(() => null))?.exact_alarm === 'granted'
  const list = upcomingAlerts(prefs, a, new Date(), DAYS).slice(0, MAX)
  await LocalNotifications.schedule({
    notifications: list.map((x, k) => ({
      id: FIRST_ID + k,
      title: alertTitle(x, a.before),
      body: alertBody(x),
      channelId: 'lawh-prayer',
      schedule: { at: x.at, allowWhileIdle: true },
      smallIcon: 'ic_stat_lawh',
      iconColor: '#1F6B52',
      // A few minutes late would spoil an alert meant for a set time before the prayer.
      isExactNotification: exact,
    })),
  })
  return true
}

// ---- iPhone: calendar ----

/** Days of prayer times put in the calendar at once; the file can be added again when they run out. */
export const CALENDAR_DAYS = 30

/**
 * An iCalendar file with an event at each prayer and an alert the chosen minutes before it. Times are the phone's own
 * (floating), worked out for the chosen place.
 */
export function prayerIcs(
  prefs: PrayerPrefs,
  a: PrayerAlerts,
  now: Date,
  url?: string,
): { ics: string; last: Date | null } {
  const list = upcomingAlerts(prefs, { ...a, enabled: true }, now, CALENDAR_DAYS)
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
  const dtstamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lawh//Quran//AR', 'CALSCALE:GREGORIAN']
  for (const x of list) {
    const title = t('صلاة {0}', PRAYER_NAMES[x.prayer])
    lines.push(
      'BEGIN:VEVENT',
      `UID:lawh-prayer-${x.prayer}-${stamp(x.prayerAt)}@lawh`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(x.prayerAt)}`,
      `DTEND:${stamp(new Date(x.prayerAt.getTime() + 10 * 60_000))}`,
      `SUMMARY:${title}`,
      ...(url ? [`URL:${url}`] : []),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${alertTitle(x, a.before)}`,
      `TRIGGER:-PT${a.before}M`,
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return { ics: fold(lines).join('\r\n') + '\r\n', last: list.length ? list[list.length - 1].prayerAt : null }
}
