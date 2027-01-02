import { useEffect, useRef, useState } from 'react'
import { CARD_THEMES, type CardTheme } from '../lib/ayahImage'
import { CanvasRecorder, type Slide, VIDEO_SIZE, drawSlide, silentSeconds, videoExtension, videoSupported } from '../lib/ayahVideo'
import { useQuran } from '../lib/context'
import { arabicDigits, mushafDigits } from '../lib/quran'
import { createStore, useStore } from '../lib/store'
import { verseOnly } from '../lib/words'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { t } from '../lib/i18n'

const videoPrefs = createStore<{ theme: CardTheme; sound: 'voice' | 'silent' }>('lawh:video', { theme: 'green', sound: 'voice' })

const MAX_AYAHS = 10
type Phase = 'setup' | 'recording' | 'done'

/** Makes a short video of the ayahs from `index` on, with the reader's own recitation or without sound. */
export function AyahVideo({ index, onClose }: { index: number; onClose: () => void }) {
  const q = useQuran()
  const prefs = useStore(videoPrefs)
  const surah = q.surahOf(index)
  const last = q.surahStarts[surah] + q.surahs[surah].ayahs - 1
  const most = Math.min(MAX_AYAHS, last - index + 1)
  const [count, setCount] = useState(Math.min(3, most))
  const [phase, setPhase] = useState<Phase>('setup')
  const [at, setAt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const recorder = useRef<CanvasRecorder | null>(null)
  const frame = useRef(0)
  const changedAt = useRef(0)

  const slides: Slide[] = Array.from({ length: count }, (_, k) => {
    const i = index + k
    return {
      text: `${verseOnly(q.text[i])}\u00A0${mushafDigits(q.ayahNo(i))}`,
      reference: t('سورة {0} • الآية {1}', q.surahs[surah].name, arabicDigits(q.ayahNo(i))),
    }
  })
  const name = `lawh-${surah + 1}-${q.ayahNo(index)}${count > 1 ? `-${q.ayahNo(index + count - 1)}` : ''}`

  // The first ayah, as a still, while choosing.
  useEffect(() => {
    if (phase !== 'setup' || !canvas.current) return
    const ctx = canvas.current.getContext('2d')!
    void document.fonts.load('48px Hafs', slides[0].text).then(() => drawSlide(ctx, slides[0], prefs.theme, 0))
  }, [phase, count, prefs.theme, index])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      if (video) URL.revokeObjectURL(video.url)
    },
    [video],
  )

  const finish = async () => {
    cancelAnimationFrame(frame.current)
    const rec = recorder.current
    recorder.current = null
    if (!rec) return
    try {
      const blob = await rec.stop()
      const file = new File([blob], `${name}.${videoExtension(blob)}`, { type: blob.type })
      setVideo({ url: URL.createObjectURL(file), file })
      setPhase('done')
    } catch {
      setError(t('تعذّر إنشاء الفيديو على هذا الجهاز.'))
      setPhase('setup')
    }
  }

  const start = async () => {
    setError(null)
    const el = canvas.current
    if (!el) return
    const ctx = el.getContext('2d')!
    await document.fonts.load('48px Hafs', slides.map((s) => s.text).join(' '))
    let audio: MediaStream | undefined
    if (prefs.sound === 'voice') {
      try {
        audio = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      } catch {
        setError(t('لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات الجهاز، أو اختر «بدون صوت».'))
        return
      }
    }
    const rec = new CanvasRecorder()
    try {
      drawSlide(ctx, slides[0], prefs.theme, 0, 0)
      rec.start(el, audio)
    } catch {
      audio?.getTracks().forEach((t) => t.stop())
      setError(t('هذا الجهاز لا يستطيع تسجيل الفيديو من التطبيق.'))
      return
    }
    recorder.current = rec
    setAt(0)
    setPhase('recording')
    const begun = performance.now()
    changedAt.current = begun
    // Without sound each ayah stays its own time; with the reader's voice they move on when the reader taps.
    const ends = slides.reduce<number[]>((acc, s) => [...acc, (acc.at(-1) ?? 0) + silentSeconds(s.text) * 1000], [])
    let shown = 0
    const tick = (now: number) => {
      if (prefs.sound === 'silent') {
        const t = now - begun
        const k = ends.findIndex((e) => t < e)
        if (k < 0) return void finish()
        if (k !== shown) {
          shown = k
          changedAt.current = now
          setAt(k)
        }
        drawSlide(ctx, slides[k], prefs.theme, t / ends.at(-1)!, (now - changedAt.current) / 400)
      } else {
        const k = stepRef.current
        drawSlide(ctx, slides[k], prefs.theme, k / slides.length, (now - changedAt.current) / 400)
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  // The ayah being recited, read by the drawing loop.
  const stepRef = useRef(0)
  const next = () => {
    if (at >= slides.length - 1) return void finish()
    stepRef.current = at + 1
    changedAt.current = performance.now()
    setAt(at + 1)
  }

  const share = async () => {
    if (!video) return
    try {
      if (navigator.canShare?.({ files: [video.file] })) {
        await navigator.share({ files: [video.file] })
        return
      }
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return
    }
    const a = document.createElement('a')
    a.href = video.url
    a.download = video.file.name
    a.click()
  }

  if (!videoSupported()) {
    return (
      <Sheet title={t('فيديو الآيات')} onClose={onClose}>
        <p className="muted">{t('هذا المتصفح لا يستطيع تسجيل الفيديو. جرّب صورة الآية بدلًا منه.')}</p>
      </Sheet>
    )
  }

  return (
    <Sheet title={t('فيديو الآيات')} onClose={() => phase !== 'recording' && onClose()}>
      {phase === 'done' && video ? (
        <video className="video-preview" src={video.url} controls playsInline />
      ) : (
        <canvas
          ref={canvas}
          width={VIDEO_SIZE.width}
          height={VIDEO_SIZE.height}
          className={'video-preview' + (phase === 'recording' ? ' live' : '')}
          aria-label={t('معاينة الفيديو')}
        />
      )}

      {phase === 'setup' && (
        <>
          <div className="stepper-row">
            <span>{t('عدد الآيات')}</span>
            <div className="stepper">
              <button className="icon-button" aria-label={t('آية أقل')} disabled={count <= 1} onClick={() => setCount(count - 1)}>
                <Icon name="chevronRight" size={18} />
              </button>
              <b>{arabicDigits(count)}</b>
              <button className="icon-button" aria-label={t('آية أكثر')} disabled={count >= most} onClick={() => setCount(count + 1)}>
                <Icon name="chevronLeft" size={18} />
              </button>
            </div>
            <span className="muted">
              {t('من {0} إلى {1}', arabicDigits(q.ayahNo(index)), arabicDigits(q.ayahNo(index + count - 1)))}
            </span>
          </div>
          <div className="segmented" role="radiogroup" aria-label={t('الصوت')}>
            <button role="radio" aria-checked={prefs.sound === 'voice'} onClick={() => videoPrefs.set((p) => ({ ...p, sound: 'voice' }))}>
              {t('بصوتك')}</button>
            <button role="radio" aria-checked={prefs.sound === 'silent'} onClick={() => videoPrefs.set((p) => ({ ...p, sound: 'silent' }))}>
              {t('بدون صوت')}</button>
          </div>
          <p className="muted">
            {prefs.sound === 'voice'
              ? t('تقرأ الآيات وهي أمامك، وتنتقل للتالية بضغطة. التسجيل يبقى على جهازك حتى تشاركه.')
              : t('تظهر كل آية وقتًا يكفي لقراءتها.')}{' '}
            {t('تلاوات القرّاء لا توضع في الفيديو، لأننا لم نجد ترخيصًا يسمح بنسخها في ملفات تُشارك.')}</p>
          <div className="chips">
            {(Object.keys(CARD_THEMES) as CardTheme[]).map((t) => (
              <button key={t} className="chip" aria-pressed={prefs.theme === t} onClick={() => videoPrefs.set((p) => ({ ...p, theme: t }))}>
                <i className="swatch" style={{ background: CARD_THEMES[t].bg[0], borderColor: CARD_THEMES[t].frame }} />
                {CARD_THEMES[t].label}
              </button>
            ))}
          </div>
          {error && <p className="muted center">{error}</p>}
          <button className="button wide" onClick={start}>
            <Icon name={prefs.sound === 'voice' ? 'mic' : 'video'} size={18} /> {prefs.sound === 'voice' ? t('ابدأ التسجيل') : t('اصنع الفيديو')}
          </button>
        </>
      )}

      {phase === 'recording' && (
        <div className="video-controls">
          <span className="rec-dot" aria-hidden="true" />
          <span>
            {t('الآية {0} من {1}', arabicDigits(at + 1), arabicDigits(slides.length))}
          </span>
          {prefs.sound === 'voice' ? (
            <button className="button" onClick={next}>
              {at >= slides.length - 1 ? t('إنهاء') : t('الآية التالية')}
            </button>
          ) : (
            <button className="button secondary" onClick={finish}>
              {t('إيقاف')}</button>
          )}
        </div>
      )}

      {phase === 'done' && video && (
        <>
          <button className="button wide" onClick={share}>
            <Icon name="share" size={18} /> {t('مشاركة الفيديو')}</button>
          <button
            className="button wide secondary"
            onClick={() => {
              URL.revokeObjectURL(video.url)
              setVideo(null)
              stepRef.current = 0
              setPhase('setup')
            }}
          >
            <Icon name="refresh" size={18} /> {t('من جديد')}</button>
        </>
      )}
    </Sheet>
  )
}
