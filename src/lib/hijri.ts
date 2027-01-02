import { hijriLocale } from './i18n'
import { settings } from './store'

export interface Hijri {
  day: number
  month: number
  year: number
  /** «١٤ رجب ١٤٤٨ هـ» */
  text: string
  /** «رجب» */
  monthName: string
}

const DAY = 86_400_000

const numeric = (() => {
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    })
  } catch {
    return null
  }
})()
const words = (() => {
  try {
    return new Intl.DateTimeFormat(hijriLocale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  } catch {
    return null
  }
})()

/**
 * The Hijri date of a day by the Umm al-Qura calendar, moved by `offset` days (the user's setting, for where the month
 * was seen to begin a day earlier or later). Null where the device has no Hijri calendar.
 */
export function hijri(date = new Date(), offset = settings.get().hijriOffset ?? 0): Hijri | null {
  if (!numeric || !words) return null
  const at = new Date(date.getTime() + offset * DAY)
  const parts = Object.fromEntries(numeric.formatToParts(at).map((p) => [p.type, p.value]))
  const month = Number(parts.month)
  const text = words.format(at)
  const monthName = words.formatToParts(at).find((p) => p.type === 'month')?.value ?? ''
  return { day: Number(parts.day), month, year: Number(parseInt(parts.year)), text, monthName }
}

export const isRamadan = (date: Date) => hijri(date)?.month === 9
