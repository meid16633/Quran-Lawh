import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { PlacePicker } from '../components/PlacePicker'
import { kaabaDistance, qiblaBearing } from '../lib/prayer'
import { prayerPrefs } from '../lib/prayerPrefs'
import { arabicDigits } from '../lib/quran'
import { back } from '../lib/router'
import { useStore } from '../lib/store'
import { t } from '../lib/i18n'

type Compass = 'off' | 'asking' | 'on' | 'denied' | 'none'

interface IOSOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number
}
type WithPermission = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

/** Direction of the Kaaba, turning with the phone's compass where it has one. */
export function Qibla() {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const { place } = useStore(prayerPrefs)
  const [heading, setHeading] = useState<number | null>(null)
  const [compass, setCompass] = useState<Compass>('off')
  const [picking, setPicking] = useState(false)
  const facing = useRef(false)

  const bearing = place ? qiblaBearing(place) : 0
  const diff = heading === null ? null : ((bearing - heading + 540) % 360) - 180
  const aligned = diff !== null && Math.abs(diff) < 4

  useEffect(() => {
    if (aligned && !facing.current) navigator.vibrate?.(40)
    facing.current = aligned
  }, [aligned])

  useEffect(() => {
    if (compass !== 'on') return
    let got = false
    const ios = (e: Event) => {
      const h = (e as IOSOrientationEvent).webkitCompassHeading
      if (typeof h === 'number') {
        got = true
        setHeading(h)
      }
    }
    const android = (e: Event) => {
      const { alpha, absolute } = e as DeviceOrientationEvent
      if (alpha !== null && absolute !== false) {
        got = true
        setHeading((360 - alpha) % 360)
      }
    }
    window.addEventListener('deviceorientation', ios)
    window.addEventListener('deviceorientationabsolute', android)
    // No reading after a while: this device has no compass the browser can use.
    const none = setTimeout(() => got || setCompass('none'), 3000)
    return () => {
      clearTimeout(none)
      window.removeEventListener('deviceorientation', ios)
      window.removeEventListener('deviceorientationabsolute', android)
    }
  }, [compass])

  const start = async () => {
    const D = (window as { DeviceOrientationEvent?: WithPermission }).DeviceOrientationEvent
    if (!D) return setCompass('none')
    if (D.requestPermission) {
      setCompass('asking')
      try {
        setCompass((await D.requestPermission()) === 'granted' ? 'on' : 'denied')
      } catch {
        setCompass('denied')
      }
    } else setCompass('on')
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('اتجاه القبلة')}</h1>
      </header>
      <main className="content">
        {!place || picking ? (
          <section className="card">
            <span className="card-title small">{t('أين أنت؟')}</span>
            <p className="muted">{t('يُحسب اتجاه القبلة على جهازك من موقعك التقريبي، ولا يُرسل الموقع إلى أي مكان.')}</p>
            <PlacePicker onDone={() => setPicking(false)} />
          </section>
        ) : (
          <>
            <div className={'qibla' + (aligned ? ' aligned' : '')}>
              <svg viewBox="-110 -110 220 220" className="qibla-dial" aria-hidden="true">
                <g style={{ transform: `rotate(${-(heading ?? 0)}deg)` }} className="qibla-rose">
                  <circle r="100" className="dial-ring" />
                  <circle r="84" className="dial-inner" />
                  {Array.from({ length: 72 }, (_, k) => (
                    <line
                      key={k}
                      y1={-100}
                      y2={k % 18 === 0 ? -88 : k % 2 ? -96 : -92}
                      transform={`rotate(${k * 5})`}
                      className="dial-tick"
                    />
                  ))}
                  {(
                    [
                      [t('ش'), 0],
                      [t('شر'), 90],
                      [t('ج'), 180],
                      [t('غ'), 270],
                    ] as const
                  ).map(([l, a]) => (
                    <text
                      key={l}
                      transform={`rotate(${a}) translate(0 -70) rotate(${-a})`}
                      className={'dial-letter' + (a === 0 ? ' north' : '')}
                    >
                      {l}
                    </text>
                  ))}
                  <g transform={`rotate(${bearing})`}>
                    <line y1={-8} y2={-58} className="qibla-needle" />
                    <g transform="translate(0 -70)" className="qibla-kaaba">
                      <rect x={-9} y={-9} width={18} height={18} rx={2} />
                      <rect x={-9} y={-4} width={18} height={3} className="band" />
                    </g>
                  </g>
                  <circle r="6" className="dial-hub" />
                </g>
                <path d="M0 -108 L-7 -96 L7 -96 Z" className="dial-pointer" />
              </svg>
            </div>
            <p className="qibla-status">
              {aligned
                ? t('أنت متجه إلى القبلة')
                : diff !== null
                  ? t('استدر {0} {1}°', diff > 0 ? 'يمينًا' : 'يسارًا', arabicDigits(Math.round(Math.abs(diff))))
                  : t('القبلة على {0}° من الشمال', arabicDigits(Math.round(bearing)))}
            </p>

            {compass !== 'on' && (
              <section className="card">
                {compass === 'none' ? (
                  <p className="muted">
                    {t('لا يعطي هذا الجهاز قراءة البوصلة للتطبيق. ضع الهاتف أفقيًا واجعل حرف «ش» جهة الشمال، فتكون القبلة عند الكعبة في الدائرة.')}</p>
                ) : compass === 'denied' ? (
                  <p className="muted">
                    {t('لم يُسمح باستخدام البوصلة. يمكنك السماح بها من إعدادات سفاري (الحركة والاتجاه) ثم المحاولة مرة أخرى.')}</p>
                ) : (
                  <p className="muted">{t('شغّل البوصلة لتدور الدائرة مع هاتفك، ثم استدر حتى يصل السهم إلى الكعبة.')}</p>
                )}
                {compass !== 'none' && (
                  <button className="button wide" disabled={compass === 'asking'} onClick={() => void start()}>
                    <Icon name="compass" size={20} /> {t('شغّل البوصلة')}</button>
                )}
              </section>
            )}

            <section className="card settings-section">
              <button className="row place-row" onClick={() => setPicking(true)}>
                <Icon name="pin" size={20} />
                <span className="row-main">
                  <span className="row-title">{place.name || t('موقعي')}</span>
                  <span className="row-sub">
                    {t('المسافة إلى مكة')}{' '}{arabicDigits(Math.round(kaabaDistance(place)).toLocaleString('en-US'))} {t('كم')}</span>
                </span>
                <span className="text-button">{t('تغيير')}</span>
              </button>
              <p className="muted">
                {t('ضع الهاتف أفقيًا بعيدًا عن المعادن والمغناطيس. إن بدا الاتجاه غير ثابت فحرّك الهاتف على شكل ٨ لمعايرة البوصلة. البوصلة تشير إلى الشمال المغناطيسي، وقد يختلف عن الشمال الحقيقي درجات قليلة.')}</p>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
