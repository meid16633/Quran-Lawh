import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { useQuran } from '../lib/context'
import { searchAdhkar } from '../lib/duas'
import { playerSettings } from '../lib/player'
import { arabicDigits, type Quran } from '../lib/quran'
import { RECITERS } from '../lib/reciters'
import { back, navigate } from '../lib/router'
import { SearchIndex, jumps, normalize } from '../lib/search'
import { useStore } from '../lib/store'
import { t } from '../lib/i18n'

let cached: { quran: Quran; index: SearchIndex } | null = null

function useSearchIndex(): SearchIndex {
  const q = useQuran()
  if (cached?.quran !== q) cached = { quran: q, index: new SearchIndex(q) }
  return cached.index
}

/** Ready searches, opened at once: surahs people look for most, and Ayat al-Kursi, as [label, surah, ayah]. */
const SUGGESTIONS: [string, number, number][] = [
  [t('الكهف'), 18, 1],
  [t('الملك'), 67, 1],
  [t('الواقعة'), 56, 1],
  [t('الرحمن'), 55, 1],
  [t('البقرة'), 2, 1],
  [t('آية الكرسي'), 2, 255],
]

type Revelation = 'all' | 'meccan' | 'medinan'

interface Recognition {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionCtor = new () => Recognition

/** The device's own speech recognition, where the browser has it (Safari on iPhone does, through Siri). */
const Speech = (): RecognitionCtor | undefined =>
  (window as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition

export function Search({ initialQuery }: { initialQuery: string }) {
  const q = useQuran()
  const index = useSearchIndex()
  const [query, setQuery] = useState(initialQuery)
  const deferred = useDeferredValue(query)
  const [revelation, setRevelation] = useState<Revelation>('all')
  const [juz, setJuz] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const player = useStore(playerSettings)

  const keep = useMemo(() => {
    if (revelation === 'all' && !juz) return undefined
    return (i: number) =>
      (revelation === 'all' || q.surahs[q.surahOf(i)].meccan === (revelation === 'meccan')) &&
      (!juz || q.juzOf(i) === juz)
  }, [q, revelation, juz])

  const { ref, surahs, ayahs, places, reciters, adhkar } = useMemo(() => {
    const n = normalize(deferred)
    return {
      ref: index.reference(deferred),
      surahs: index.surahs(deferred),
      ayahs: index.ayahs(deferred, 300, keep),
      places: jumps(deferred, q.pageCount, q.surahs.length),
      reciters: n.length >= 2 ? RECITERS.filter((r) => normalize(r.name).includes(n)) : [],
      adhkar: searchAdhkar(deferred).length,
    }
  }, [index, deferred, keep, q])

  const open = (path: string) => {
    navigate(`search?q=${encodeURIComponent(query)}`, { replace: true })
    navigate(path)
  }
  const openAyah = (i: number) => open(`read/${q.pageOf(i)}?a=${i}`)
  const searching = normalize(deferred).length >= 2

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <input
          className="input search-input"
          type="search"
          autoFocus
          placeholder={t('كلمة، سورة، ٢:٢٥٥، صفحة، جزء، قارئ')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('بحث')}
        />
        <VoiceButton onText={setQuery} onError={setMessage} />
      </header>
      <main className="content">
        {message && <p className="notice">{message}</p>}

        {!query.trim() && (
          <>
            <h2 className="section-title">{t('اقتراحات')}</h2>
            <div className="chips suggestions">
              {SUGGESTIONS.map(([label, surah, ayah]) => {
                const i = q.indexOf(surah, ayah)
                return (
                  <button
                    key={label}
                    className="chip"
                    onClick={() => navigate(`read/${q.pageOf(i)}${ayah > 1 ? `?a=${i}` : ''}`)}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <p className="muted">
              {t('ابحث بكلمة من الآية دون تشكيل، أو باسم سورة، أو بالموضع (٢:٢٥٥ أو البقرة ٢٥٥)، أو برقم الصفحة (ص ٥٠)، أو بالجزء (جزء ٣ أو جزء عم)، أو باسم قارئ.')}</p>
          </>
        )}

        {places.length > 0 && (
          <div className="jump-grid">
            {places.map((p) => (
              <button
                key={JSON.stringify(p)}
                className="card jump"
                onClick={() =>
                  open(
                    `read/${p.page ?? q.pageOf(p.surah !== undefined ? q.surahStarts[p.surah] : q.juzStart(p.juz!))}`,
                  )
                }
              >
                <span className="card-label">{p.page ? t('الصفحة') : p.juz ? t('الجزء') : t('السورة')}</span>
                <span className="card-title">
                  {p.page ? arabicDigits(p.page) : p.juz ? arabicDigits(p.juz) : q.surahs[p.surah!].name}
                </span>
              </button>
            ))}
          </div>
        )}

        {ref !== null && (
          <button className="card" onClick={() => openAyah(ref)}>
            <span className="card-label">{t('انتقل إلى')}</span>
            <span className="card-title">
              {q.surahs[q.surahOf(ref)].name} {t('• آية')}{' '}{arabicDigits(q.ayahNo(ref))}
            </span>
          </button>
        )}

        {reciters.length > 0 && (
          <ul className="list">
            {reciters.map((r) => (
              <li key={r.id}>
                <button
                  className="row"
                  onClick={() => {
                    playerSettings.set((p) => ({ ...p, reciter: r.id }))
                    setMessage(t('صار القارئ {0}. اضغط أي آية في المصحف ثم «استماع».', r.name))
                  }}
                >
                  <span className="cat-icon">
                    <Icon name="headphones" />
                  </span>
                  <span className="row-main">
                    <span className="row-title">{r.name}</span>
                    <span className="row-sub">{t('قارئ')}{r.note ? ` • ${r.note}` : ''}</span>
                  </span>
                  <span className="row-end">{player.reciter === r.id ? <Icon name="check" size={18} /> : t('اختر')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {surahs.length > 0 && (
          <ul className="list">
            {surahs.map((s) => (
              <li key={s}>
                <button className="row" onClick={() => open(`read/${q.pageOf(q.surahStarts[s])}`)}>
                  <span className="badge">{arabicDigits(s + 1)}</span>
                  <span className="row-main">
                    <span className="row-title quran-font">{q.surahs[s].name}</span>
                    <span className="row-sub">
                      {t('سورة')}{' '}{q.surahs[s].meccan ? t('مكية') : t('مدنية')} • {arabicDigits(q.surahs[s].ayahs)} {t('آية • ص')}{' '}
                      {arabicDigits(q.pageOf(q.surahStarts[s]))}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {adhkar > 0 && (
          <button className="card adhkar-link" onClick={() => open('adhkar')}>
            <Icon name="hands" />
            <span className="row-main">
              <span className="mini-title">{t('في الأذكار والأدعية')}</span>
              <span className="mini-sub">{arabicDigits(adhkar)} {t('نتيجة، ابحث عنها هناك')}</span>
            </span>
            <Icon name="chevronLeft" size={18} />
          </button>
        )}

        {searching && (
          <div className="search-filters" role="group" aria-label={t('تصفية الآيات')}>
            <Icon name="filter" size={18} />
            <div className="chips compact">
              {(
                [
                  ['all', t('الكل')],
                  ['meccan', t('المكية')],
                  ['medinan', t('المدنية')],
                ] as const
              ).map(([id, label]) => (
                <button key={id} className="chip" aria-pressed={revelation === id} onClick={() => setRevelation(id)}>
                  {label}
                </button>
              ))}
            </div>
            <select
              className="input juz-select"
              value={juz}
              onChange={(e) => setJuz(Number(e.target.value))}
              aria-label={t('الجزء')}
            >
              <option value={0}>{t('كل الأجزاء')}</option>
              {Array.from({ length: 30 }, (_, k) => (
                <option key={k} value={k + 1}>
                  {t('الجزء')}{' '}{arabicDigits(k + 1)}
                </option>
              ))}
            </select>
          </div>
        )}

        {searching && (ayahs.total > 0 || (!surahs.length && !reciters.length && !places.length && ref === null)) && (
          <p className="result-count">
            {ayahs.total === 0
              ? t('لا توجد آيات')
              : ayahs.total > ayahs.results.length
                ? t('{0} آية (يُعرض أول {1})', arabicDigits(ayahs.total), arabicDigits(ayahs.results.length))
                : t('{0} آية', arabicDigits(ayahs.total))}
          </p>
        )}

        {ayahs.results.length > 0 && (
          <ul className="list">
            {ayahs.results.map((i) => (
              <li key={i}>
                <button className="row result" onClick={() => openAyah(i)}>
                  <span className="row-main">
                    <span className="row-sub">
                      {q.surahs[q.surahOf(i)].name} {t('• آية')}{' '}{arabicDigits(q.ayahNo(i))} {t('• ص')}{' '}{arabicDigits(q.pageOf(i))} {t('• الجزء')}{' '}{arabicDigits(q.juzOf(i))}
                    </span>
                    <span className="quran-font result-text">{q.text[i]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}

/** Search by voice, where the device can turn speech into text; hidden where it cannot. */
function VoiceButton({ onText, onError }: { onText: (t: string) => void; onError: (m: string | null) => void }) {
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  useEffect(() => () => rec.current?.stop(), [])
  const Ctor = Speech()
  if (!Ctor) return null
  const toggle = () => {
    if (listening) return rec.current?.stop()
    const r = new Ctor()
    r.lang = 'ar-SA'
    r.interimResults = true
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(' '))
    r.onerror = (e) =>
      onError(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? t('لم يُسمح باستخدام الميكروفون أو التعرّف على الكلام. فعّلهما من إعدادات الهاتف.')
          : e.error === 'no-speech'
            ? t('لم أسمع شيئًا. اضغط الميكروفون وتكلّم.')
            : t('تعذّر البحث بالصوت الآن.'),
      )
    r.onend = () => setListening(false)
    rec.current = r
    onError(null)
    setListening(true)
    r.start()
  }
  return (
    <button
      className={'icon-button mic' + (listening ? ' on' : '')}
      aria-label={listening ? t('إيقاف الاستماع') : t('ابحث بصوتك')}
      aria-pressed={listening}
      onClick={toggle}
    >
      <Icon name="mic" />
    </button>
  )
}
