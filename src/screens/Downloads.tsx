import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { deleteSurah, downloadSurah, downloadedSurahs, storageUsed } from '../lib/audioCache'
import { useQuran } from '../lib/context'
import { playerSettings } from '../lib/player'
import { arabicDigits } from '../lib/quran'
import { BOOKS, type Book, TRANSLATIONS, type Translation } from '../data/books'
import { deleteItem, downloadItem, filesOf, keptCount } from '../lib/content'
import { GROUPS, RECITERS, reciterById } from '../lib/reciters'
import { back, navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { t } from '../lib/i18n'

interface Progress {
  surah: number
  done: number
  total: number
}

export function Downloads({ books = false }: { books?: boolean }) {
  return books ? (
    <Shell books>
      <BookDownloads />
    </Shell>
  ) : (
    <AudioDownloads />
  )
}

function AudioDownloads() {
  const q = useQuran()
  const settings = useStore(playerSettings)
  const reciter = reciterById(settings.reciter)
  const [have, setHave] = useState<Set<number> | null>(null)
  const [queue, setQueue] = useState<number[]>([])
  const [progress, setProgress] = useState<Progress | null>(null)
  const [used, setUsed] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const supported = typeof caches !== 'undefined'

  const refresh = useCallback(async () => {
    setHave(await downloadedSurahs(q, reciter))
    setUsed(await storageUsed())
  }, [q, reciter])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Work through the queue one surah at a time.
  useEffect(() => {
    if (progress || !queue.length) return
    const surah = queue[0]
    const ctrl = new AbortController()
    abort.current = ctrl
    setProgress({ surah, done: 0, total: 1 })
    downloadSurah(q, reciter, surah, (done, total) => setProgress({ surah, done, total }), ctrl.signal)
      .then(
        () => setError(null),
        (e: Error) => {
          if (e.name !== 'AbortError') setError(t('توقف التحميل. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.'))
          setQueue([])
        },
      )
      .finally(() => {
        setProgress(null)
        setQueue((list) => list.filter((s) => s !== surah))
        void refresh()
      })
  }, [queue, progress, q, reciter, refresh])

  useEffect(() => () => abort.current?.abort(), [])

  const enqueue = (surahs: number[]) =>
    setQueue((list) => [...list, ...surahs.filter((s) => !list.includes(s) && !have?.has(s))])

  if (!supported) {
    return (
      <Shell>
        <p className="muted">{t('هذا المتصفح لا يدعم حفظ التلاوات على الجهاز.')}</p>
      </Shell>
    )
  }

  return (
    <Shell>
      <section className="card settings-section">
        <h2>{t('القارئ')}</h2>
        <select
          className="input"
          value={settings.reciter}
          disabled={Boolean(progress)}
          onChange={(e) => playerSettings.set((s) => ({ ...s, reciter: e.target.value }))}
        >
          {GROUPS.map(([g, label]) => (
            <optgroup key={g} label={label}>
              {RECITERS.filter((r) => r.groups[0] === g).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <p className="muted">
          {t('السورة تُحمَّل مرة واحدة ثم تعمل بدون إنترنت. المصحف كاملًا بصوت قارئ واحد قرابة ١ جيجابايت، وجزء عمّ نحو ٤٠ ميجابايت.')}{used !== null && t(' المساحة المستخدمة الآن: {0} ميجابايت.', arabicDigits(Math.round(used / 1e6)))}
        </p>
        <div className="button-row">
          <button className="button secondary" onClick={() => enqueue(Array.from({ length: 37 }, (_, k) => 77 + k))}>
            {t('تحميل جزء عمّ')}</button>
          <button className="button secondary" onClick={() => enqueue([0, 1, 17, 35, 66])}>
            {t('الفاتحة والبقرة والكهف ويس والملك')}</button>
          {queue.length > 0 && (
            <button
              className="button ghost"
              onClick={() => {
                setQueue([])
                abort.current?.abort()
              }}
            >
              {t('إيقاف التحميل')}</button>
          )}
        </div>
        {error && <p className="warn">{error}</p>}
      </section>

      <ul className="list">
        {q.surahs.map((s, i) => {
          const isDone = have?.has(i)
          const active = progress?.surah === i
          const waiting = !active && queue.includes(i)
          return (
            <li key={i} className="row-with-action">
              <div className="row">
                <span className="badge">{arabicDigits(i + 1)}</span>
                <span className="row-main">
                  <span className="row-title quran-font">{s.name}</span>
                  {active ? (
                    <span className="bar-track">
                      <span className="bar-fill" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                    </span>
                  ) : (
                    <span className="row-sub">
                      {isDone ? t('محمّلة ✓') : waiting ? t('في الانتظار…') : t('{0} آية', arabicDigits(s.ayahs))}
                    </span>
                  )}
                </span>
              </div>
              {isDone ? (
                <button
                  className="icon-button"
                  aria-label={t('حذف {0}', s.name)}
                  onClick={async () => {
                    await deleteSurah(q, reciter, i)
                    void refresh()
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              ) : (
                <button className="icon-button" aria-label={t('تحميل {0}', s.name)} disabled={active || waiting} onClick={() => enqueue([i])}>
                  <Icon name="download" size={20} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </Shell>
  )
}

function Shell({ children, books = false }: { children: React.ReactNode; books?: boolean }) {
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('بدون إنترنت')}</h1>
      </header>
      <main className="content">
        <div className="segmented two" role="radiogroup" aria-label={t('النوع')}>
          <button role="radio" aria-checked={!books} onClick={() => books && navigate('downloads', { replace: true })}>
            {t('التلاوات')}</button>
          <button role="radio" aria-checked={books} onClick={() => !books && navigate('downloads?t=books', { replace: true })}>
            {t('التفاسير والترجمات')}</button>
        </div>
        {children}
      </main>
    </div>
  )
}

/** Tafsirs, books of the sciences of the ayah and translations, kept whole on the device for reading offline. */
function BookDownloads() {
  const items: (Book | Translation)[] = [...BOOKS, ...TRANSLATIONS]
  const [kept, setKept] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState<{ key: string; done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const key = (x: Book | Translation) => ('slug' in x ? x.id : `t-${x.id}`)

  const refresh = useCallback(async () => {
    const out: Record<string, number> = {}
    for (const x of items) out[key(x)] = await keptCount(x)
    setKept(out)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => () => abort.current?.abort(), [])

  if (typeof caches === 'undefined') return <p className="muted">{t('هذا المتصفح لا يدعم حفظ الكتب على الجهاز.')}</p>

  const get = async (x: Book | Translation) => {
    const ctrl = new AbortController()
    abort.current = ctrl
    setError(null)
    setBusy({ key: key(x), done: 0, total: filesOf(x).length })
    try {
      await downloadItem(x, (done, total) => setBusy({ key: key(x), done, total }), ctrl.signal)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(t('توقف التحميل. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.'))
    }
    setBusy(null)
    void refresh()
  }

  return (
    <>
      <p className="muted">
        {t('كل سورة تفتحها في تفسير أو ترجمة تبقى على جهازك تلقائيًا. ولتقرأ كتابًا كاملًا بدون إنترنت، حمّله هنا مرة واحدة.')}</p>
      {error && <p className="warn">{error}</p>}
      <ul className="list">
        {items.map((x) => {
          const k = key(x)
          const total = filesOf(x).length
          const have = kept[k] ?? 0
          const isBook = 'slug' in x
          const active = busy?.key === k
          return (
            <li key={k} className="row-with-action">
              <div className="row">
                <span className="row-main">
                  <span className="row-title">{isBook ? x.short : t('ترجمة {0}', x.language.replace(/^ال/, ''))}</span>
                  {active ? (
                    <span className="bar-track">
                      <span className="bar-fill" style={{ width: `${(busy.done / busy.total) * 100}%` }} />
                    </span>
                  ) : (
                    <span className="row-sub">
                      {isBook ? x.title.split(' – ')[0] : x.translator}
                      {' • '}
                      {have === total
                        ? t('محمّل كاملًا ✓')
                        : have > 0
                          ? t('{0} من {1} سورة على الجهاز', arabicDigits(have), arabicDigits(total))
                          : isBook
                            ? t('نحو {0} ميجابايت للتحميل', arabicDigits(Math.max(1, Math.round(x.mb / 4))))
                            : t('نحو ١ ميجابايت')}
                    </span>
                  )}
                </span>
              </div>
              {active ? (
                <button className="icon-button" aria-label={t('إيقاف')} onClick={() => abort.current?.abort()}>
                  <Icon name="close" size={18} />
                </button>
              ) : have === total ? (
                <button
                  className="icon-button"
                  aria-label={t('حذف {0}', isBook ? x.short : x.language)}
                  onClick={async () => {
                    await deleteItem(x)
                    void refresh()
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              ) : (
                <button className="icon-button" aria-label={t('تحميل')} disabled={Boolean(busy)} onClick={() => void get(x)}>
                  <Icon name="download" size={20} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
