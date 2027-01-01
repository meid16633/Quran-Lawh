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
        <button className="icon-button" aria-label="رجوع" onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">مواقيت الصلاة</h1>
      </header>
      <main className="content">
        {!times || picking ? (
          <section className="card">
            <span className="card-title small">{times ? 'غيّر المكان' : 'أين تصلي؟'}</span>
            <p className="muted">تُحسب المواقيت والقبلة على جهازك من موقعك التقريبي، ولا يُرسل الموقع إلى أي مكان.</p>
            <PlacePicker onDone={() => setPicking(false)} />
            {times && (
              <button className="text-button" onClick={() => setPicking(false)}>
                إلغاء
              </button>
            )}
          </section>
        ) : (
          <>
            <section className="card prayer-hero">
              <span className="card-label">الصلاة القادمة</span>
              <span className="prayer-next">
                {PRAYER_NAMES[times.next.id]} <small>{clock(times.next.at)}</small>
              </span>
              <span className="prayer-count" aria-label={`بعد ${remaining(times.next.at.getTime() - now.getTime())}`}>
                {countdown(times.next.at.getTime() - now.getTime())}
              </span>
              <span className="prayer-date">
                {h ? `${h.text} • ` : ''}
                {now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}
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
                      <span className="row-title">{PRAYER_NAMES[id]}</span>
                    </span>
                    {id === times.next.id && (
                      <span className="prayer-left">بعد {remaining(times.next.at.getTime() - now.getTime())}</span>
                    )}
                    <span className="row-end prayer-time">{clock(times.today[id])}</span>
                  </div>
                </li>
              ))}
            </ul>

            <button className="card adhkar-link" onClick={() => navigate('qibla')}>
              <Icon name="kaaba" />
              <span className="row-main">
                <span className="mini-title">اتجاه القبلة</span>
                <span className="mini-sub">بالبوصلة</span>
              </span>
              <Icon name="chevronLeft" size={18} />
            </button>

            <Alerts />

            <section className="card settings-section">
              <h2>طريقة الحساب</h2>
              <button className="row place-row" onClick={() => setPicking(true)}>
                <Icon name="pin" size={20} />
                <span className="row-main">
                  <span className="row-title">{prefs.place!.name || 'موقعي'}</span>
                  <span className="row-sub">
                    {arabicDigits(prefs.place!.lat.toFixed(2))}، {arabicDigits(prefs.place!.lng.toFixed(2))}
                  </span>
                </span>
                <span className="text-button">تغيير</span>
              </button>
              <label className="field">
                <span className="field-label">الطريقة</span>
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
                <span className="field-label">العصر</span>
                <div className="segmented" role="radiogroup" aria-label="حساب العصر">
                  {(
                    [
                      [1, 'الجمهور'],
                      [2, 'الحنفي'],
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
                <span>أظهر الصلاة القادمة أعلى صفحة المصحف</span>
              </label>
              <p className="muted">قد يختلف الوقت دقيقة أو دقيقتين عن تقويم مسجدك، بحسب ما يضيفه من احتياط.</p>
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
      ? `والعشاء ${arabicDigits(m.isha.angle)}°`
      : `والعشاء بعد المغرب بـ${arabicDigits(m.isha.minutes)} دقيقة${m.isha.ramadan ? ` (${arabicDigits(m.isha.ramadan)} في رمضان)` : ''}`
  return `الفجر عند انخفاض الشمس ${arabicDigits(m.fajr)}° تحت الأفق، ${isha}.`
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
      setMessage('لم يُسمح بالإشعارات. فعّلها للوح من إعدادات الهاتف ثم حاول مرة أخرى.')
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
    const until = last?.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) ?? ''
    setMessage(
      `افتح الملف واختر «إضافة الكل»: مواقيت ${arabicDigits(CALENDAR_DAYS)} يومًا حتى ${until}، وبعدها أضف ملفًا جديدًا من هنا. إن غيّرت المدة أو المكان فأضف الملف من جديد.`,
    )
  }

  return (
    <section className="card settings-section">
      <h2>التنبيه قبل الصلاة</h2>
      {native && (
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={a.enabled}
            onChange={(e) => void update({ enabled: e.target.checked }, e.target.checked)}
          />
          <span>نبّهني قبل كل صلاة</span>
        </label>
      )}
      <div className="field">
        <span className="field-label">قبلها بـ</span>
        <div className="chips" role="radiogroup" aria-label="قبل الصلاة بكم دقيقة">
          {BEFORE_CHOICES.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={a.before === m}
              className="chip"
              onClick={() => void update({ before: m })}
            >
              {arabicDigits(m)} د
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="field-label">لأي صلاة</span>
        <div className="chips" role="group" aria-label="الصلوات">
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
            تطبيق الويب على الآيفون لا يستطيع إرسال إشعار وهو مغلق، فتُضاف التنبيهات إلى تقويم الهاتف: حدث عند كل صلاة
            وتنبيه قبلها بالمدة التي اخترتها.
          </p>
          <button className="button wide secondary" onClick={addToCalendar}>
            <Icon name="calendar" size={20} /> أضف التنبيهات إلى التقويم
          </button>
        </>
      )}
      {message && <p className="notice">{message}</p>}
    </section>
  )
}
