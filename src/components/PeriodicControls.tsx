import { useState } from 'react'
import { useQuran } from '../lib/context'
import {
  BATCH,
  CALENDAR_EVENTS,
  type Kind,
  MIN_MINUTES,
  type Periodic,
  type Unit,
  applyPeriodic,
  calendarAllowed,
  intervalMs,
  nudges,
  periodic,
  periodicAvailable,
  periodicIcs,
  previewPeriodic,
} from '../lib/periodic'
import { arabicDigits } from '../lib/quran'
import { useStore } from '../lib/store'
import { Icon } from './Icon'
import { t, locale } from '../lib/i18n'

const KINDS: [Kind, string][] = [
  ['ayah', t('آيات')],
  ['hadith', t('أحاديث')],
  ['dhikr', t('أذكار')],
]

const UNITS: [Unit, string][] = [
  ['minute', t('دقيقة')],
  ['hour', t('ساعة')],
  ['day', t('يوم')],
]

const PRESETS: [number, Unit, string][] = [
  [15, 'minute', t('ربع ساعة')],
  [30, 'minute', t('نصف ساعة')],
  [1, 'hour', t('ساعة')],
  [3, 'hour', t('٣ ساعات')],
  [6, 'hour', t('٦ ساعات')],
  [1, 'day', t('يوميًا')],
]

/** «آية وذكر على شاشة القفل»: what to show, how often, and when to stay quiet. */
export function PeriodicControls() {
  const q = useQuran()
  const p = useStore(periodic)
  const native = periodicAvailable()
  const [message, setMessage] = useState<string | null>(null)
  const [sample, setSample] = useState(() => nudges(q, p, [new Date()], Date.now())[0])

  const update = async (patch: Partial<Periodic>) => {
    const next = { ...periodic.get(), ...patch }
    periodic.set(next)
    if (!native) return setMessage(null)
    const ok = await applyPeriodic(q, next)
    if (!ok && next.enabled) {
      periodic.set({ ...next, enabled: false })
      setMessage(t('لم يُسمح بالإشعارات. فعّلها للتطبيق من إعدادات الهاتف ثم حاول مرة أخرى.'))
    } else {
      setMessage(next.enabled ? t('ستظهر لك {0}.', describe(next)) : null)
    }
  }

  const toggleKind = (k: Kind) => {
    const kinds = p.kinds.includes(k) ? p.kinds.filter((x) => x !== k) : [...p.kinds, k]
    if (kinds.length) void update({ kinds })
  }

  const preview = async () => {
    if (native) {
      const ok = await previewPeriodic(q, p)
      setMessage(ok ? t('سيظهر إشعار تجريبي بعد ثوانٍ.') : t('لم يُسمح بالإشعارات. فعّلها من إعدادات الهاتف.'))
    } else {
      setSample(nudges(q, p, [new Date()], Date.now())[0])
    }
  }

  const addToCalendar = () => {
    const { ics, last } = periodicIcs(q, p, new Date(), Date.now(), location.href.split('#')[0])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    a.download = 'lawh-adhkar.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    const until = last.toLocaleDateString(locale, { day: 'numeric', month: 'long' })
    setMessage(
      t('افتح الملف واختر «إضافة الكل»: {0} تنبيه حتى {1}، وبعدها أضف ملفًا جديدًا من هنا.', arabicDigits(CALENDAR_EVENTS), until),
    )
  }

  const tooShort = p.unit === 'minute' && p.every < MIN_MINUTES

  return (
    <div className="reminder periodic">
      {native && (
        <label className="toggle-row">
          <input type="checkbox" checked={p.enabled} onChange={(e) => void update({ enabled: e.target.checked })} />
          <span>{t('أظهر لي آية أو حديثًا أو ذكرًا على شاشة القفل')}</span>
        </label>
      )}

      <div className="field">
        <div className="field-label">{t('ماذا يظهر')}</div>
        <div className="chips" role="group" aria-label={t('ماذا يظهر')}>
          {KINDS.map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={p.kinds.includes(k)} onClick={() => toggleKind(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <div className="field-label">{t('كل كم؟')}</div>
        <div className="chips" role="radiogroup" aria-label={t('كل كم')}>
          {PRESETS.map(([every, unit, label]) => (
            <button
              key={label}
              role="radio"
              aria-checked={p.every === every && p.unit === unit}
              className="chip"
              onClick={() => void update({ every, unit })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="interval-row">
          <span>{t('أو كل')}</span>
          <input
            className="input number-input"
            type="number"
            inputMode="numeric"
            min={1}
            max={999}
            value={p.every}
            aria-label={t('العدد')}
            onChange={(e) => {
              const every = Math.min(999, Math.max(1, Math.round(Number(e.target.value) || 1)))
              void update({ every })
            }}
          />
          <select className="input" value={p.unit} aria-label={t('الوحدة')} onChange={(e) => void update({ unit: e.target.value as Unit })}>
            {UNITS.map(([u, label]) => (
              <option key={u} value={u}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {tooShort && <p className="muted">{t('أقصر مدة')}{' '}{arabicDigits(MIN_MINUTES)} {t('دقيقة، فستظهر كل')}{' '}{arabicDigits(MIN_MINUTES)} {t('دقيقة.')}</p>}
      </div>

      {p.unit === 'day' ? (
        <label className="toggle-row">
          <span>{t('في الساعة')}</span>
          <input className="input time-input" type="time" value={p.time} onChange={(e) => void update({ time: e.target.value })} />
        </label>
      ) : (
        <div className="field">
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={p.quiet.enabled}
              onChange={(e) => void update({ quiet: { ...p.quiet, enabled: e.target.checked } })}
            />
            <span>{t('لا تُظهر شيئًا وقت النوم')}</span>
          </label>
          {p.quiet.enabled && (
            <div className="interval-row">
              <span>{t('من')}</span>
              <input
                className="input time-input"
                type="time"
                value={p.quiet.from}
                aria-label={t('من')}
                onChange={(e) => void update({ quiet: { ...p.quiet, from: e.target.value } })}
              />
              <span>{t('إلى')}</span>
              <input
                className="input time-input"
                type="time"
                value={p.quiet.to}
                aria-label={t('إلى')}
                onChange={(e) => void update({ quiet: { ...p.quiet, to: e.target.value } })}
              />
            </div>
          )}
        </div>
      )}

      {native && (
        <label className="toggle-row">
          <input type="checkbox" checked={p.sound} onChange={(e) => void update({ sound: e.target.checked })} />
          <span>{t('بصوت التنبيه')}</span>
        </label>
      )}

      {!native && (
        <div className="periodic-sample">
          <small>{sample.title}</small>
          <p>{sample.body}</p>
        </div>
      )}

      <div className="button-row">
        <button className="button secondary" onClick={() => void preview()}>
          <Icon name="bell" size={18} /> {native ? t('جرّب الآن') : t('مثال آخر')}
        </button>
        {!native && calendarAllowed(p) && (
          <button className="button secondary" onClick={addToCalendar}>
            <Icon name="calendar" size={18} /> {t('أضف إلى التقويم')}</button>
        )}
      </div>
      {!native && (
        <p className="muted">
          {calendarAllowed(p)
            ? t('على الآيفون لا يستطيع الموقع إظهار إشعارات وحده، فتُضاف التذكيرات إلى تقويم الهاتف وتظهر تنبيهاته على شاشة القفل.')
            : t('على الآيفون تُضاف التذكيرات إلى تقويم الهاتف، وهذا يناسب مدة ساعة أو أكثر. في تطبيق أندرويد تعمل كل المدد.')}
        </p>
      )}
      {native && p.enabled && (
        <p className="muted">{t('تُجدَّد التذكيرات كلما فتحت التطبيق، فإن لم تفتحه طويلًا تتوقف بعد')}{' '}{describeBatch(p)}.</p>
      )}
      {message && <p className="muted">{message}</p>}
    </div>
  )
}

function describe(p: Periodic): string {
  const n = Math.max(1, Math.round(p.every))
  const what = p.kinds.length === 3 ? t('آية أو حديث أو ذكر') : p.kinds.map((k) => KINDS.find(([x]) => x === k)![1]).join(t(' و'))
  if (p.unit === 'day') return t('{0} {1} الساعة {2}', what, n === 1 ? 'كل يوم' : `كل ${arabicDigits(n)} أيام`, arabicDigits(p.time))
  const minutes = intervalMs(p) / 60_000
  const every =
    minutes === 60 ? t('كل ساعة') : minutes % 60 ? t('كل {0} دقيقة', arabicDigits(minutes)) : t('كل {0} ساعات', arabicDigits(minutes / 60))
  return `${what} ${every}`
}

/** How long a scheduled batch lasts, in words (longer in fact, since quiet hours are skipped). */
function describeBatch(p: Periodic): string {
  const days = (intervalMs(p) * BATCH) / 86_400_000
  if (days < 2) return t('{0} ساعة تقريبًا', arabicDigits(Math.round(days * 24)))
  return t('{0} يومًا تقريبًا', arabicDigits(Math.round(days)))
}
