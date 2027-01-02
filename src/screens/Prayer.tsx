import { useLayoutEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { PlacePicker } from '../components/PlacePicker'
import { hijri } from '../lib/hijri'
import {
  METHODS,
  PRAYERS,
  PRAYER_NAMES,
  clock,
  countdown,
  methodById,
  remaining,
  type MethodId,
  type PrayerId,
  FARD,
} from '../lib/prayer'
import {
  BEFORE_CHOICES,
  CALENDAR_DAYS,
  alertsAvailable,
  applyPrayerAlerts,
  prayerAlerts,
  prayerIcs,
  type PrayerAlerts,
} from '../lib/prayerAlerts'
import { prayerPrefs } from '../lib/prayerPrefs'
import { arabicDigits } from '../lib/quran'
import { back, navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { usePrayerTimes } from '../lib/useNow'
import { t, locale } from '../lib/i18n'

/** Prayer times at the chosen place, the time left to the next prayer, how they are worked out, and alerts. */
export function Prayer() {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const prefs = useStore(prayerPrefs)
  const { times, now } = usePrayerTimes(1000)
  const [picking, setPicking] = useState(false)
  const h = hijri(now)

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('مواقيت الصلاة')}</h1>
      </header>
      <main className="content">
        {!times || picking ? (
          <section className="card">
            <span className="card-title small">{times ? t('غيّر المكان') : t('أين تصلي؟')}</span>
            <p className="muted">{t('تُحسب المواقيت والقبلة على جهازك من موقعك التقريبي، ولا يُرسل الموقع إلى أي مكان.')}</p>
            <PlacePicker onDone={() => setPicking(false)} />
            {times && (
              <button className="text-button" onClick={() => setPicking(false)}>
                {t('إلغاء')}</button>
            )}
          </section>
        ) : (
          <>
            <section className="card prayer-hero">
              <span className="card-label">{t('الصلاة القادمة')}</span>
              <span className="prayer-next">
                {PRAYER_NAMES[times.next.id]} <small>{clock(times.next.at)}</small>
              </span>
              <span className="prayer-count" aria-label={t('بعد {0}', remaining(times.next.at.getTime() - now.getTime()))}>
                {countdown(times.next.at.getTime() - now.getTime())}
              </span>
              <span className="prayer-date">
                {h ? `${h.text} • ` : ''}
                {now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
              </span>
            </section>

            <ul className="list prayer-list">
              {PRAYERS.map((id) => (
                <li key={id}>
                  <div
                    className={
                      'row' + (id === times.next.id ? ' next' : '') + (id === times.current.id ? ' current' : '')
                    }
                  >
                    <span className="row-main">
                      <span className="row-title" data-now={t('الآن')}>{PRAYER_NAMES[id]}</span>
                    </span>
                    {id === times.next.id && (
                      <span className="prayer-left">{t('بعد')}{' '}{remaining(times.next.at.getTime() - now.getTime())}</span>
                    )}
                    <span className="row-end prayer-time">{clock(times.today[id])}</span>
                  </div>
                </li>
              ))}
            </ul>

            <button className="card adhkar-link" onClick={() => navigate('qibla')}>
              <Icon name="kaaba" />
              <span className="row-main">
                <span className="mini-title">{t('اتجاه القبلة')}</span>
                <span className="mini-sub">{t('بالبوصلة')}</span>
              </span>
              <Icon name="chevronLeft" size={18} />
            </button>

            <Alerts />

            <section className="card settings-section">
              <h2>{t('طريقة الحساب')}</h2>
              <button className="row place-row" onClick={() => setPicking(true)}>
                <Icon name="pin" size={20} />
                <span className="row-main">
                  <span className="row-title">{prefs.place!.name || t('موقعي')}</span>
                  <span className="row-sub">
                    {arabicDigits(prefs.place!.lat.toFixed(2))}{t('،')}{' '}{arabicDigits(prefs.place!.lng.toFixed(2))}
                  </span>
                </span>
                <span className="text-button">{t('تغيير')}</span>
              </button>
              <label className="field">
                <span className="field-label">{t('الطريقة')}</span>
                <select
                  className="input"
                  value={prefs.method}
                  onChange={(e) => prayerPrefs.set((p) => ({ ...p, method: e.target.value as MethodId }))}
                >
                  {METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="muted">{describe(prefs.method)}</p>
              <div className="field">
                <span className="field-label">{t('العصر')}</span>
                <div className="segmented" role="radiogroup" aria-label={t('حساب العصر')}>
                  {(
                    [
                      [1, t('الجمهور')],
                      [2, t('الحنفي')],
                    ] as const
                  ).map(([v, label]) => (
                    <button
                      key={v}
                      role="radio"
                      aria-checked={prefs.asr === v}
                      onClick={() => prayerPrefs.set((p) => ({ ...p, asr: v }))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={prefs.inReader}
                  onChange={(e) => prayerPrefs.set((p) => ({ ...p, inReader: e.target.checked }))}
                />
                <span>{t('أظهر الصلاة القادمة أعلى صفحة المصحف')}</span>
              </label>
              <p className="muted">{t('قد يختلف الوقت دقيقة أو دقيقتين عن تقويم مسجدك، بحسب ما يضيفه من احتياط.')}</p>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function describe(id: MethodId): string {
  const m = methodById(id)
  const isha =
    'angle' in m.isha
      ? t('والعشاء {0}°', arabicDigits(m.isha.angle))
      : t('والعشاء بعد المغرب بـ{0} دقيقة{1}', arabicDigits(m.isha.minutes), m.isha.ramadan ? ` (${arabicDigits(m.isha.ramadan)} في رمضان)` : '')
  return t('الفجر عند انخفاض الشمس {0}° تحت الأفق، {1}.', arabicDigits(m.fajr), isha)
}

/** A set number of minutes before each prayer: notifications in the Android app, calendar alerts on iPhone. */
function Alerts() {
  const a = useStore(prayerAlerts)
  const prefs = useStore(prayerPrefs)
  const native = alertsAvailable()
  const [message, setMessage] = useState<string | null>(null)

  const update = async (patch: Partial<PrayerAlerts>, ask = false) => {
    const next = { ...a, ...patch }
    prayerAlerts.set(next)
    if (!native) return
    const ok = await applyPrayerAlerts(prefs, next, ask)
    if (!ok && next.enabled) {
      prayerAlerts.set({ ...next, enabled: false })
      setMessage(t('لم يُسمح بالإشعارات. فعّلها للوح من إعدادات الهاتف ثم حاول مرة أخرى.'))
    } else setMessage(null)
  }

  const toggle = (id: PrayerId) =>
    void update({ off: a.off.includes(id) ? a.off.filter((x) => x !== id) : [...a.off, id] })

  const addToCalendar = () => {
    const { ics, last } = prayerIcs(prefs, a, new Date(), location.href.split('#')[0])
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    link.download = 'lawh-prayer.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    const until = last?.toLocaleDateString(locale, { day: 'numeric', month: 'long' }) ?? ''
    setMessage(
      t('افتح الملف واختر «إضافة الكل»: مواقيت {0} يومًا حتى {1}، وبعدها أضف ملفًا جديدًا من هنا. إن غيّرت المدة أو المكان فأضف الملف من جديد.', arabicDigits(CALENDAR_DAYS), until),
    )
  }

  return (
    <section className="card settings-section">
      <h2>{t('التنبيه قبل الصلاة')}</h2>
      {native && (
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={a.enabled}
            onChange={(e) => void update({ enabled: e.target.checked }, e.target.checked)}
          />
          <span>{t('نبّهني قبل كل صلاة')}</span>
        </label>
      )}
      <div className="field">
        <span className="field-label">{t('قبلها بـ')}</span>
        <div className="chips" role="radiogroup" aria-label={t('قبل الصلاة بكم دقيقة')}>
          {BEFORE_CHOICES.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={a.before === m}
              className="chip"
              onClick={() => void update({ before: m })}
            >
              {arabicDigits(m)} {t('د')}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="field-label">{t('لأي صلاة')}</span>
        <div className="chips" role="group" aria-label={t('الصلوات')}>
          {FARD.map((id) => (
            <button key={id} className="chip" aria-pressed={!a.off.includes(id)} onClick={() => toggle(id)}>
              {PRAYER_NAMES[id]}
            </button>
          ))}
        </div>
      </div>
      {!native && (
        <>
          <p className="muted">
            {t('تطبيق الويب على الآيفون لا يستطيع إرسال إشعار وهو مغلق، فتُضاف التنبيهات إلى تقويم الهاتف: حدث عند كل صلاة وتنبيه قبلها بالمدة التي اخترتها.')}</p>
          <button className="button wide secondary" onClick={addToCalendar}>
            <Icon name="calendar" size={20} /> {t('أضف التنبيهات إلى التقويم')}</button>
        </>
      )}
      {message && <p className="notice">{message}</p>}
    </section>
  )
}
