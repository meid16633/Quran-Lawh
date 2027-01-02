import { describe, expect, it } from 'vitest'
import { dateOfDay, dayNumber } from './dates'
import { dueSummaries, monthOf, previousRange, records, summarize, summaryIcs, upcomingReminders, weekOf, weekday } from './summary'

const day = (y: number, m: number, d: number) => dayNumber(new Date(y, m - 1, d, 12))
const log = (entries: [number, number][]) =>
  Object.fromEntries(entries.map(([d, read]) => [String(d), { read, reviewed: 0 }]))

describe('reading summary', () => {
  it('runs the week from Saturday to Friday', () => {
    // 2 January 2027 is a Saturday.
    const sat = day(2027, 1, 2)
    expect(weekday(sat)).toBe(6)
    expect(weekOf(sat)).toEqual({ start: sat, end: sat + 6 })
    expect(weekOf(sat + 6)).toEqual({ start: sat, end: sat + 6 })
    expect(weekOf(sat - 1)).toEqual({ start: sat - 7, end: sat - 1 })
    expect(weekday(weekOf(day(2027, 3, 17)).start)).toBe(6)
  })

  it('finds the calendar month and the one before', () => {
    expect(monthOf(day(2027, 2, 14))).toEqual({ start: day(2027, 2, 1), end: day(2027, 2, 28) })
    expect(previousRange('month', day(2027, 1, 1))).toEqual({ start: day(2026, 12, 1), end: day(2026, 12, 31) })
    expect(dateOfDay(monthOf(day(2028, 2, 3)).end).getDate()).toBe(29)
  })

  it('totals the pages of each day and averages them over the period', () => {
    const w = weekOf(day(2027, 1, 2))
    const s = summarize(log([[w.start, 10], [w.start + 2, 4], [w.start + 6, 7], [w.start - 1, 50]]), w, w.end + 3)
    expect(s.days.map((d) => d.pages)).toEqual([10, 0, 4, 0, 0, 0, 7])
    expect(s.total).toBe(21)
    expect(s.average).toBe(3)
    expect(s.activeDays).toBe(3)
    expect(s.best).toEqual({ day: w.start, pages: 10 })
  })

  it('averages a running week over the days so far', () => {
    const w = weekOf(day(2027, 1, 2))
    const s = summarize(log([[w.start, 6], [w.start + 1, 2]]), w, w.start + 1)
    expect(s.counted).toBe(2)
    expect(s.average).toBe(4)
  })

  it('opens the summary of the week and month that ended, once, for someone who read before', () => {
    const today = day(2027, 1, 2) // a Saturday, in the first week of a new month
    const history = log([[today - 10, 5]])
    expect(dueSummaries(history, { week: 0, month: 0 }, today)).toEqual(['month', 'week'])
    const lastWeek = previousRange('week', today).start
    const lastMonth = previousRange('month', today).start
    expect(dueSummaries(history, { week: lastWeek, month: lastMonth }, today)).toEqual([])
    // A new reader, with nothing before this week, gets no summary yet.
    expect(dueSummaries(log([[today, 3]]), { week: 0, month: 0 }, today)).toEqual([])
    expect(dueSummaries({}, { week: 0, month: 0 }, today)).toEqual([])
  })

  it('keeps the best day, week and month, and the weeks read every day', () => {
    const w = weekOf(day(2026, 12, 5)).start
    const r = records(log([0, 1, 2, 3, 4, 5, 6].map((k) => [w + k, k === 3 ? 20 : 5] as [number, number])))
    expect(r).toEqual({ bestDay: 20, bestWeek: 50, bestMonth: 50, fullWeeks: 1 })
  })

  it('reminds on Saturday mornings and on the first of the month', () => {
    const list = upcomingReminders(new Date(2027, 0, 2, 8), 2)
    expect(list.map((x) => [x.at.getDate(), x.at.getMonth(), x.period])).toEqual([
      [2, 0, 'week'],
      [9, 0, 'week'],
      [1, 1, 'month'],
      [1, 2, 'month'],
    ])
    expect(list.every((x) => x.at.getHours() === 9)).toBe(true)
  })

  it('puts two repeating reminders with a link to the summary in the calendar file', () => {
    const ics = summaryIcs(new Date(2027, 0, 2, 10), 'https://example.org/lawh/')
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SA')
    expect(ics).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=1')
    expect(ics).toContain('DTSTART:20270109T090000')
    expect(ics).toContain('DTEND:20270109T091000')
    expect(ics).toContain('URL:https://example.org/lawh/#/summary?p=week')
  })
})
