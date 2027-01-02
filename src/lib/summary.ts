import { Capacitor } from '@capacitor/core'
import { dateOfDay, dayNumber } from './dates'
import type { DayActivity } from './hifz'
import { t } from './i18n'
import { fold } from './periodic'
import { createStore } from './store'

/**
 * Reading summaries: the pages read on each day of a week (Saturday to Friday) or a calendar month, their total and
 * the daily average. Built from the daily log the reader already keeps (activity[day].read), so nothing new is
 * recorded and everything stays on the device. The summary of the week (or month) that just ended opens by itself the
 * first time the app is opened in the new week (or month); the Android app can also send a notification on Saturday
 * morning and on the first of the month, and on iPhone the same reminders can go in the calendar.
 */

export type Period = 'week' | 'month'

export interface Range {
  /** First and last day numbers, both included. */
  start: number
  end: number
}

/** Day of the week of a day number: 0 Sunday … 6 Saturday (day 0, 1970-01-01, was a Thursday). */
export const weekday = (day: number) => (day + 4) % 7

/** The week (Saturday to Friday) holding `day`. */
export function weekOf(day: number): Range {
  const start = day - ((weekday(day) + 1) % 7)
  return { start, end: start + 6 }
}

/** The calendar month holding `day`. */
export function monthOf(day: number): Range {
  const d = dateOfDay(day)
  return {
    start: dayNumber(new Date(d.getFullYear(), d.getMonth(), 1, 12)),
    end: dayNumber(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)),
  }
}

export const rangeOf = (period: Period, day: number) => (period === 'week' ? weekOf(day) : monthOf(day))

/** The period just before the one holding `day`. */
export const previousRange = (period: Period, day: number) => rangeOf(period, rangeOf(period, day).start - 1)

export interface Summary extends Range {
  days: { day: number; pages: number }[]
  total: number
  /** Days with at least one page read. */
  activeDays: number
  /** Days counted for the average: the whole period, or up to today while it is still running. */
  counted: number
  average: number
  best: { day: number; pages: number } | null
}

export function summarize(log: Record<string, DayActivity>, range: Range, today: number): Summary {
  const days = []
  for (let d = range.start; d <= range.end; d++) days.push({ day: d, pages: log[d]?.read ?? 0 })
  const total = days.reduce((n, x) => n + x.pages, 0)
  const counted = Math.max(1, Math.min(range.end, today) - range.start + 1)
  const best = days.reduce<Summary['best']>((b, x) => (x.pages > (b?.pages ?? 0) ? x : b), null)
  return {
    ...range,
    days,
    total,
    activeDays: days.filter((x) => x.pages > 0).length,
    counted,
    average: total / counted,
    best,
  }
}

/** Best pages in one day, one week and one month, and weeks read every day: for the badges. */
export function records(log: Record<string, DayActivity>) {
  const weeks = new Map<number, { pages: number; days: number }>()
  const months = new Map<number, number>()
  let bestDay = 0
  for (const [key, a] of Object.entries(log)) {
    if (!a.read) continue
    const d = Number(key)
    bestDay = Math.max(bestDay, a.read)
    const w = weeks.get(weekOf(d).start) ?? { pages: 0, days: 0 }
    weeks.set(weekOf(d).start, { pages: w.pages + a.read, days: w.days + 1 })
    const m = monthOf(d).start
    months.set(m, (months.get(m) ?? 0) + a.read)
  }
  return {
    bestDay,
    bestWeek: Math.max(0, ...[...weeks.values()].map((w) => w.pages)),
    bestMonth: Math.max(0, ...months.values()),
    fullWeeks: [...weeks.values()].filter((w) => w.days === 7).length,
  }
}

/** The first day of the week (or month) whose summary was last shown by itself. */
export const summarySeen = createStore<{ week: number; month: number }>('lawh:summary-seen', { week: 0, month: 0 })

/**
 * The summaries that should open by themselves today: the week (or month) that ended, if it was not shown yet and the
 * reader had used the app before it ended. The month comes first when both are due.
 */
export function dueSummaries(log: Record<string, DayActivity>, seen: { week: number; month: number }, today: number): Period[] {
  const firstDay = Math.min(...Object.entries(log).filter(([, a]) => a.read + a.reviewed > 0).map(([d]) => Number(d)))
  const due: Period[] = []
  for (const period of ['month', 'week'] as Period[]) {
    const last = previousRange(period, today)
    if (seen[period] < last.start && firstDay <= last.end) due.push(period)
  }
  return due
}

/** Marks the summaries of the periods that ended before today as shown. */
export function markSeen(periods: Period[], today = dayNumber()) {
  summarySeen.set((s) => {
    const next = { ...s }
    for (const p of periods) next[p] = Math.max(next[p], previousRange(p, today).start)
    return next
  })
}

/** "السبت ٢٦ ديسمبر – الجمعة ١ يناير" or "ديسمبر ٢٠٢٦". */
export function rangeLabel(period: Period, r: Range, locale: string): string {
  if (period === 'month') return dateOfDay(r.start).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  const f = (d: number) => dateOfDay(d).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
  return `${f(r.start)} – ${f(r.end)}`
}

// ---- Reminders ----

export interface SummaryReminder {
  enabled: boolean
}

export const summaryReminder = createStore<SummaryReminder>('lawh:summary-reminder', { enabled: false })

/** When the reminders come: Saturday (and the first of the month) at this hour. */
export const REMINDER_HOUR = 9

/** The next `n` Saturday mornings and first-of-month mornings after `now`, in order. */
export function upcomingReminders(now: Date, n: number): { at: Date; period: Period }[] {
  const weeks: { at: Date; period: Period }[] = []
  const months: { at: Date; period: Period }[] = []
  const today = dayNumber(now)
  for (let d = today; (weeks.length < n || months.length < n) && d < today + 800; d++) {
    const date = dateOfDay(d)
    const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), REMINDER_HOUR)
    if (at <= now) continue
    // On a Saturday that is also the first of the month, one notification opens both.
    if (date.getDate() === 1) months.length < n && months.push({ at, period: 'month' })
    else if (weekday(d) === 6) weeks.length < n && weeks.push({ at, period: 'week' })
  }
  return [...weeks, ...months].sort((a, b) => a.at.getTime() - b.at.getTime())
}

export const reminderTitle = (p: Period) => (p === 'week' ? t('ملخص قراءتك للأسبوع الماضي') : t('ملخص قراءتك للشهر الماضي'))
export const reminderBody = () => t('كم صفحة قرأت كل يوم، ومعدّلك اليومي، وأوسمتك. اضغط لتراه.')

/** Notifications need the Android app: an iPhone web app cannot wake itself up. */
export const summaryNotificationsAvailable = () => Capacitor.isNativePlatform()

const FIRST_ID = 4000
const AHEAD = 4

/**
 * Replaces the scheduled summary notifications (four Saturdays and four month starts ahead; topped up whenever the app
 * comes to the foreground), or cancels them. `ask`: the user just turned them on, so Android may ask for permission;
 * otherwise nothing is asked. Returns false if notifications are not allowed.
 */
export async function applySummaryReminder(r: SummaryReminder, ask = false): Promise<boolean> {
  if (!summaryNotificationsAvailable()) return false
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.cancel({ notifications: Array.from({ length: AHEAD * 2 }, (_, k) => ({ id: FIRST_ID + k })) })
  if (!r.enabled) return true
  let perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted' && ask) perm = await LocalNotifications.requestPermissions()
  if (perm.display !== 'granted') return false
  await LocalNotifications.createChannel({ id: 'lawh-summary', name: t('ملخص القراءة'), importance: 3, visibility: 1 })
  await LocalNotifications.schedule({
    notifications: upcomingReminders(new Date(), AHEAD).map((x, k) => ({
      id: FIRST_ID + k,
      title: reminderTitle(x.period),
      body: reminderBody(),
      channelId: 'lawh-summary',
      schedule: { at: x.at, allowWhileIdle: true },
      smallIcon: 'ic_stat_lawh',
      iconColor: '#1F6B52',
      extra: { summary: x.period },
    })),
  })
  return true
}

/**
 * iPhone: an iCalendar file with two repeating events, every Saturday and on the first of every month at
 * REMINDER_HOUR, each with an alert and a link that opens the summary in the app.
 */
export function summaryIcs(now: Date, appUrl: string): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = (d: Date, minute = 0) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(REMINDER_HOUR)}${pad(minute)}00`
  const dtstamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const next = upcomingReminders(now, 1)
  const first = (p: Period) => next.find((x) => x.period === p)?.at ?? now
  const event = (p: Period, rule: string) => [
    'BEGIN:VEVENT',
    `UID:lawh-summary-${p}@lawh`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART:${stamp(first(p))}`,
    `DTEND:${stamp(first(p), 10)}`,
    `RRULE:${rule}`,
    `SUMMARY:${reminderTitle(p)}`,
    `DESCRIPTION:${reminderBody()}`,
    `URL:${appUrl}#/summary?p=${p}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${reminderTitle(p)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
  ]
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lawh//Quran//AR',
    'CALSCALE:GREGORIAN',
    ...event('week', 'FREQ=WEEKLY;BYDAY=SA'),
    ...event('month', 'FREQ=MONTHLY;BYMONTHDAY=1'),
    'END:VCALENDAR',
  ]
  return fold(lines).join('\r\n') + '\r\n'
}
