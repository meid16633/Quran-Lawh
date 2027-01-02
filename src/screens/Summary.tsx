import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { BADGES } from '../lib/achievements'
import { count, pagesWord } from '../lib/arabic'
import { dateOfDay, dayNumber } from '../lib/dates'
import { activity } from '../lib/hifz'
import { locale, t } from '../lib/i18n'
import { badgesEarned, useProgress } from '../lib/progress'
import { arabicDigits } from '../lib/quran'
import { back, navigate } from '../lib/router'
import { useStore } from '../lib/store'
import {
  type Period,
  type Summary as Sum,
  applySummaryReminder,
  markSeen,
  previousRange,
  rangeLabel,
  rangeOf,
  summarize,
  summaryIcs,
  summaryNotificationsAvailable,
  summaryReminder,
  weekday,
} from '../lib/summary'

/** Saturday first, as the week of the summary runs Saturday to Friday. */
const WEEK_DAYS = [t('سبت'), t('أحد'), t('إثنين'), t('ثلاثاء'), t('أربعاء'), t('خميس'), t('جمعة')]
const dayName = (day: number) => WEEK_DAYS[(weekday(day) + 1) % 7]

/** Badges about reading, offered as the next goal at the end of a summary. */
const READING_BADGES = ['first-page', 'pages-100', 'pages-604', 'pages-1000', 'pages-3000', 'day-juz', 'week-full', 'week-140', 'month-604']

const decimal = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 })

/**
 * The pages read on each day of a week (Saturday to Friday) or a month, with the total and the daily average. `at` is
 * the first day of the week or month shown; without it, the one that ended last.
 */
export function Summary({ period, at }: { period: Period; at: number | null }) {
  const log = useStore(activity)
  const today = dayNumber()
  const current = rangeOf(period, today)
  const last = previousRange(period, today)
  const range = at !== null && at <= current.start ? rangeOf(period, at) : last
  const sum = summarize(log, range, today)
  const before = summarize(log, previousRange(period, range.start), today)
  const running = range.start === current.start

  // Seeing the summary of the period that just ended counts as seeing it: it won't open by itself again.
  useEffect(() => {
    if (range.start === last.start) markSeen([period], today)
  }, [period, range.start, last.start, today])

  const go = (p: Period, start: number | null) =>
    navigate(`summary?p=${p}${start === null ? '' : `&at=${start}`}`, { replace: true })

  const heading = running
    ? period === 'week'
      ? t('هذا الأسبوع حتى اليوم')
      : t('هذا الشهر حتى اليوم')
    : range.start === last.start
      ? period === 'week'
        ? t('الأسبوع الماضي')
        : t('الشهر الماضي')
      : period === 'week'
        ? t('أسبوع سابق')
        : t('شهر سابق')

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('ملخص القراءة')}</h1>
      </header>
      <main className="content">
        <div className="segmented two" role="radiogroup" aria-label={t('المدة')}>
          <button role="radio" aria-checked={period === 'week'} onClick={() => period !== 'week' && go('week', null)}>
            {t('أسبوعي')}</button>
          <button role="radio" aria-checked={period === 'month'} onClick={() => period !== 'month' && go('month', null)}>
            {t('شهري')}</button>
        </div>

        <div className="period-nav">
          <button
            className="icon-button"
            aria-label={period === 'week' ? t('الأسبوع السابق') : t('الشهر السابق')}
            onClick={() => go(period, previousRange(period, range.start).start)}
          >
            <Icon name="chevronRight" />
          </button>
          <div className="period-title">
            <strong>{heading}</strong>
            <span className="muted">{rangeLabel(period, range, locale)}</span>
          </div>
          <button
            className="icon-button"
            aria-label={period === 'week' ? t('الأسبوع التالي') : t('الشهر التالي')}
            disabled={running}
            onClick={() => go(period, range.end + 1)}
          >
            <Icon name="chevronLeft" />
          </button>
        </div>

        <section className="card summary-hero">
          <span className="summary-total">{arabicDigits(sum.total)}</span>
          <span>{t('إجمالي الصفحات')}</span>
          <span className="muted">{message(sum)}</span>
        </section>

        <div className="stats">
          <div className="stat">
            <strong>{decimal(sum.average)}</strong>
            <span>{t('صفحة في اليوم')}</span>
            <small>{t('المعدل اليومي')}</small>
          </div>
          <div className="stat">
            <strong>{t('{0} من {1}', arabicDigits(sum.activeDays), arabicDigits(sum.counted))}</strong>
            <span>{t('أيام القراءة')}</span>
          </div>
          <div className="stat">
            <strong>{arabicDigits(sum.best?.pages ?? 0)}</strong>
            <span>{t('أفضل يوم')}</span>
            <small>{sum.best ? dayName(sum.best.day) : '—'}</small>
          </div>
        </div>

        {!running && (before.total > 0 || sum.total > 0) && <p className="summary-compare">{compare(period, sum, before)}</p>}

        <section className="card">
          <div className="section-head">
            <h2>{t('كل يوم')}</h2>
            <span className="muted">{t('صفحات القراءة')}</span>
          </div>
          {period === 'week' ? <WeekBars sum={sum} today={today} /> : <MonthGrid sum={sum} today={today} />}
        </section>

        <PeriodBadges sum={sum} />

        <section className="card settings-section">
          <h2>{t('التذكير بالملخص')}</h2>
          <SummaryReminderControls />
        </section>

        <p className="muted center small-note">
          {t('تُحسب الصفحة مقروءة حين تنتقل منها إلى التي بعدها في المصحف. الأسبوع من السبت إلى الجمعة، وكل ذلك محفوظ على جهازك.')}</p>
      </main>
    </div>
  )
}

function message(s: Sum): string {
  if (!s.total) return t('لم تُسجَّل قراءة في هذه المدة. صفحة واحدة اليوم بداية طيبة.')
  if (s.average >= 20) return t('ما شاء الله! جزء أو أكثر كل يوم.')
  if (s.average >= 5) return t('بارك الله فيك، واصل على هذا المعدل.')
  return t('بداية طيبة، وزيادة صفحة كل يوم تصنع فرقًا كبيرًا.')
}

function compare(period: Period, now: Sum, before: Sum): string {
  const diff = now.total - before.total
  const what = period === 'week' ? t('الأسبوع الذي قبله') : t('الشهر الذي قبله')
  if (diff > 0) return t('↑ أكثر من {0} بـ{1}', what, count(diff, pagesWord))
  if (diff < 0) return t('↓ أقل من {0} بـ{1}', what, count(-diff, pagesWord))
  return t('مثل {0} تمامًا', what)
}

function WeekBars({ sum, today }: { sum: Sum; today: number }) {
  const max = Math.max(1, ...sum.days.map((d) => d.pages))
  return (
    <div className="summary-week" role="list">
      {sum.days.map(({ day, pages }) => (
        <div key={day} role="listitem" className={'summary-day' + (day > today ? ' future' : '')}>
          <span className="summary-count">{day > today ? '' : arabicDigits(pages)}</span>
          <div className="summary-bar-area">
            <span className="summary-bar" style={{ height: `${(pages / max) * 100}%` }} />
          </div>
          <span className={'week-label' + (day === today ? ' today' : '')}>{dayName(day)}</span>
          <span className="summary-date">{arabicDigits(dateOfDay(day).getDate())}</span>
        </div>
      ))}
    </div>
  )
}

/** The month as a calendar (Saturday first) with the pages read in each day's box; a tap names the day. */
function MonthGrid({ sum, today }: { sum: Sum; today: number }) {
  const [picked, setPicked] = useState<number | null>(null)
  const lead = (weekday(sum.start) + 1) % 7
  const max = Math.max(1, ...sum.days.map((d) => d.pages))
  const chosen = sum.days.find((d) => d.day === picked)
  return (
    <>
      <div className="month-grid">
        {WEEK_DAYS.map((n) => (
          <span key={n} className="month-head">
            {n}
          </span>
        ))}
        {Array.from({ length: lead }, (_, k) => (
          <span key={'x' + k} />
        ))}
        {sum.days.map(({ day, pages }) => (
          <button
            key={day}
            className={'month-cell' + (pages ? ' read' : '') + (day === today ? ' today' : '') + (day > today ? ' future' : '')}
            style={pages ? { ['--level' as string]: String(0.25 + 0.75 * (pages / max)) } : undefined}
            aria-pressed={picked === day}
            aria-label={t('{0}: {1}', dateOfDay(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }), count(pages, pagesWord))}
            onClick={() => setPicked(picked === day ? null : day)}
          >
            <span className="month-date">{arabicDigits(dateOfDay(day).getDate())}</span>
            <strong>{day > today ? '' : pages ? arabicDigits(pages) : '–'}</strong>
          </button>
        ))}
      </div>
      {chosen && (
        <p className="notice">
          {t('{0}: {1}', dateOfDay(chosen.day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }), count(chosen.pages, pagesWord))}
        </p>
      )}
      <DayList sum={sum} today={today} />
    </>
  )
}

/** Every day of the month with its pages, opened on demand. */
function DayList({ sum, today }: { sum: Sum; today: number }) {
  const [open, setOpen] = useState(false)
  const days = sum.days.filter((d) => d.day <= today)
  return (
    <>
      <button className="button ghost wide" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t('إخفاء قائمة الأيام') : t('عرض كل يوم في قائمة')}</button>
      {open && (
        <ul className="day-list">
          {days.map(({ day, pages }) => (
            <li key={day} className={pages ? '' : 'muted'}>
              <span>{dateOfDay(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <strong>{pages ? count(pages, pagesWord) : '—'}</strong>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** The badges earned in the period, or the nearest reading badge still ahead. */
function PeriodBadges({ sum }: { sum: Sum }) {
  const got = useStore(badgesEarned)
  const p = useProgress()
  const from = dateOfDay(sum.start).getTime()
  const to = dateOfDay(sum.end + 1).getTime()
  const won = BADGES.filter((b) => got[b.id] >= from && got[b.id] < to)
  const next = BADGES.filter((b) => READING_BADGES.includes(b.id) && !got[b.id] && b.value(p) < b.target).sort(
    (a, b) => b.value(p) / b.target - a.value(p) / a.target,
  )[0]
  if (!won.length && !next) return null
  return (
    <section className="card">
      <div className="section-head">
        <h2>{won.length ? t('أوسمة هذه المدة') : t('الوسام القادم')}</h2>
        <button className="text-button" onClick={() => navigate('achievements')}>
          {t('كل الأوسمة')}</button>
      </div>
      <ul className="badges">
        {(won.length ? won : [next!]).map((b) => {
          const done = Boolean(got[b.id])
          const value = Math.min(b.value(p), b.target)
          return (
            <li key={b.id} className={'badge-item' + (done ? ' done' : '')}>
              <span className="badge-icon">
                <Icon name={b.icon} size={24} />
              </span>
              <span className="row-main">
                <strong>{b.title}</strong>
                <span className="row-sub">{b.description}</span>
                {!done && b.target > 1 && (
                  <>
                    <span className="bar-track" aria-label={t('{0} من {1}', value, b.target)}>
                      <span className="bar-fill" style={{ width: `${(value / b.target) * 100}%` }} />
                    </span>
                    <span className="row-sub">{t('{0} من {1}', arabicDigits(value), arabicDigits(b.target))}</span>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Android: a notification on Saturday morning and on the first of the month. iPhone: the same in the calendar. */
export function SummaryReminderControls() {
  const r = useStore(summaryReminder)
  const native = summaryNotificationsAvailable()
  const [note, setNote] = useState<string | null>(null)

  const toggle = async (enabled: boolean) => {
    summaryReminder.set({ enabled })
    const ok = await applySummaryReminder({ enabled }, enabled)
    if (!ok && enabled) {
      summaryReminder.set({ enabled: false })
      setNote(t('لم يُسمح بالإشعارات. فعّلها للوح من إعدادات الهاتف ثم حاول مرة أخرى.'))
    } else setNote(null)
  }

  const addToCalendar = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([summaryIcs(new Date(), location.href.split('#')[0])], { type: 'text/calendar' }))
    link.download = 'lawh-summary.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    setNote(t('افتح الملف واختر «إضافة الكل»: تذكير كل سبت وأول كل شهر الساعة ٩ صباحًا، وفيه رابط يفتح الملخص.'))
  }

  return (
    <>
      {native ? (
        <label className="toggle-row">
          <input type="checkbox" checked={r.enabled} onChange={(e) => void toggle(e.target.checked)} />
          <span>{t('أرسل لي إشعارًا بالملخص كل سبت وأول كل شهر، الساعة ٩ صباحًا')}</span>
        </label>
      ) : (
        <>
          <p className="muted">
            {t('تطبيق الويب على الآيفون لا يستطيع إرسال إشعار وهو مغلق، لكن الملخص يظهر لك أول ما تفتح لوح في الأسبوع الجديد أو الشهر الجديد. ويمكنك إضافة تذكير متكرر إلى تقويم الهاتف.')}</p>
          <button className="button wide secondary" onClick={addToCalendar}>
            <Icon name="calendar" size={20} /> {t('أضف التذكير إلى التقويم')}</button>
        </>
      )}
      {note && <p className="notice">{note}</p>}
    </>
  )
}
