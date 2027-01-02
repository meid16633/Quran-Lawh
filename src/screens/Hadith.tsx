import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { type HadithBook, loadHadith, shareHadith } from '../lib/hadith'
import {
  type BookHadith,
  HADITH_BOOKS,
  type HadithBookIndex,
  downloadBook,
  keptKitabs,
  kitabOfNumber,
  loadBookIndex,
  loadKitab,
  shareBookText,
} from '../lib/hadithBooks'
import { arabicDigits } from '../lib/quran'
import { back, navigate } from '../lib/router'

function useHadith() {
  const [data, setData] = useState<HadithBook | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    loadHadith().then(setData, () => setFailed(true))
  }, [])
  return { data, failed }
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label="رجوع" onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{title}</h1>
      </header>
      <main className="content">{children}</main>
    </div>
  )
}

/** The first words of the Prophet's saying, for the list. */
const opening = (text: string) => {
  const q = text.indexOf('"')
  const words = (q >= 0 ? text.slice(q + 1) : text).replace(/["«»]/g, '').trim().split(/\s+/)
  return words.slice(0, 9).join(' ') + (words.length > 9 ? '…' : '')
}

/** The books of hadith: al-Nawawi's Forty with its explanation, and the complete books. */
export function HadithLibrary() {
  return (
    <Shell title="كتب الحديث">
      <section className="card hadith-intro">
        <p>
          لا يظهر هنا إلا حديث وجدنا لفظه كلمةً كلمة في نسخة ثانية مستقلة من كتابه، وما اختلف لفظه بين النسختين تُرك.
        </p>
      </section>
      <ul className="list">
        <li>
          <button className="row" onClick={() => navigate('hadith/nawawi')}>
            <span className="badge">
              <Icon name="quote" size={18} />
            </span>
            <span className="row-main">
              <span className="row-title">الأربعون النووية</span>
              <span className="row-sub">بشرح ابن دقيق العيد</span>
            </span>
            <Icon name="chevronLeft" size={18} />
          </button>
        </li>
        {HADITH_BOOKS.map((b) => (
          <li key={b.id}>
            <button className="row" onClick={() => navigate(`hadith/${b.id}`)}>
              <span className="badge">
                <Icon name="book" size={18} />
              </span>
              <span className="row-main">
                <span className="row-title">{b.title}</span>
                <span className="row-sub">{b.sub}</span>
              </span>
              <Icon name="chevronLeft" size={18} />
            </button>
          </li>
        ))}
      </ul>
    </Shell>
  )
}

function useBookIndex(id: string) {
  const [index, setIndex] = useState<HadithBookIndex | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    loadBookIndex(id).then(setIndex, () => setFailed(true))
  }, [id])
  return { index, failed }
}

const OFFLINE = 'تعذّر التحميل. افتح الكتاب مرة وأنت متصل بالإنترنت، ثم تبقى أبوابه التي فتحتها على جهازك.'

/** A complete book: its kitabs, a number to go to, and the whole book for offline reading. */
export function HadithBookScreen({ id }: { id: string }) {
  const { index, failed } = useBookIndex(id)
  const title = HADITH_BOOKS.find((b) => b.id === id)?.title ?? 'كتاب الحديث'
  const [num, setNum] = useState('')
  const [kept, setKept] = useState<number | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  useEffect(() => {
    if (index) keptKitabs(index).then(setKept, () => {})
  }, [index])
  const n = Number(num.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))
  const target = index && n > 0 ? kitabOfNumber(index, n) : null

  return (
    <Shell title={title}>
      {failed ? (
        <p className="muted">{OFFLINE}</p>
      ) : !index ? (
        <p className="muted">جارٍ التحميل…</p>
      ) : (
        <>
          <section className="card hadith-intro">
            <span className="card-label">{index.author}</span>
            <p>
              {arabicDigits(index.kept)} حديثًا من {arabicDigits(index.total)}، بأسانيدها، على {index.numbering}. تُرك{' '}
              {arabicDigits(index.total - index.kept)} حديثًا لم يتطابق لفظها كلمةً كلمة مع النسخة الثانية من الكتاب.
            </p>
            <form
              className="goto"
              onSubmit={(e) => {
                e.preventDefault()
                if (target) navigate(`hadith/${id}/${target.n}?h=${n}`)
              }}
            >
              <input
                className="input"
                inputMode="numeric"
                placeholder="رقم الحديث"
                aria-label="رقم الحديث"
                value={num}
                onChange={(e) => setNum(e.target.value)}
              />
              <button className="button" disabled={!target}>
                انتقال
              </button>
            </form>
            <div className="button-row">
              <button
                className="button secondary"
                disabled={progress !== null || kept === index.kitabs.length}
                onClick={() => {
                  setProgress('٠٪')
                  downloadBook(index, (d, t) => setProgress(`${arabicDigits(Math.round((d / t) * 100))}٪`)).then(
                    () => {
                      setProgress(null)
                      setKept(index.kitabs.length)
                    },
                    () => setProgress(null),
                  )
                }}
              >
                <Icon name="download" size={18} />{' '}
                {kept === index.kitabs.length ? 'الكتاب كله على جهازك' : progress ? `جارٍ التحميل ${progress}` : 'تحميل الكتاب كله'}
              </button>
            </div>
          </section>
          <ul className="list">
            {index.kitabs.map((k) => (
              <li key={k.n}>
                <button className="row" onClick={() => navigate(`hadith/${id}/${k.n}`)}>
                  <span className="badge">{arabicDigits(k.n)}</span>
                  <span className="row-main">
                    <span className="row-title">{k.title}</span>
                    <span className="row-sub">
                      {arabicDigits(k.count)} حديثًا{k.first && ` • ${k.first}–${k.last}`}
                    </span>
                  </span>
                  <Icon name="chevronLeft" size={18} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Shell>
  )
}

/** The hadiths of one kitab, one after another. */
export function KitabScreen({ id, n, highlight }: { id: string; n: number; highlight: number | null }) {
  const { index, failed } = useBookIndex(id)
  const [hadiths, setHadiths] = useState<BookHadith[] | null>(null)
  const [error, setError] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const scrolled = useRef(false)
  useEffect(() => {
    setHadiths(null)
    document.querySelector('.content')?.scrollTo(0, 0)
    loadKitab(id, n).then(setHadiths, () => setError(true))
  }, [id, n])
  const kitab = index?.kitabs.find((k) => k.n === n)
  const k = index ? index.kitabs.findIndex((x) => x.n === n) : -1

  useEffect(() => {
    if (!hadiths || highlight === null || scrolled.current) return
    scrolled.current = true
    const western = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))
    const j = hadiths.findIndex((h) => h[0] && western(h[0]) >= highlight)
    if (j < 0) return
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => document.querySelector(`[data-idx="${j}"]`)?.scrollIntoView({ block: 'start' })),
    )
    if (western(hadiths[j][0]) !== highlight) {
      setNote(`الحديث ${arabicDigits(highlight)} لم يتطابق لفظه في النسختين فتُرك`)
      setTimeout(() => setNote(null), 3500)
    }
  }, [hadiths])

  const share = async (h: BookHadith) => {
    if (!index || !kitab) return
    const text = shareBookText(index, kitab, h)
    try {
      if (navigator.share) return await navigator.share({ text })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(text)
      setNote('نُسخ الحديث ومصدره')
    } catch {
      setNote('تعذّرت المشاركة')
    }
    setTimeout(() => setNote(null), 2500)
  }

  return (
    <Shell title={kitab?.title ?? HADITH_BOOKS.find((b) => b.id === id)?.title ?? 'الحديث'}>
      {failed || error ? (
        <p className="muted">{OFFLINE}</p>
      ) : !index || !hadiths ? (
        <p className="muted">جارٍ التحميل…</p>
      ) : (
        <>
          <p className="muted kitab-head">
            {index.title} • {arabicDigits(hadiths.length)} حديثًا
            {kitab && kitab.total > kitab.count && ` (تُرك ${arabicDigits(kitab.total - kitab.count)} لم يتطابق لفظها)`}
          </p>
          {hadiths.map((h, j) => (
            <article key={j} className="card hadith-card book-hadith" data-idx={j}>
              {h[0] && <span className="badge hadith-num">{h[0]}</span>}
              <p className="hadith-text">{h[1]}</p>
              <button className="text-button" onClick={() => share(h)}>
                <Icon name="share" size={16} /> مشاركة
              </button>
            </article>
          ))}
          {note && <div className="toast">{note}</div>}
          <div className="hadith-nav">
            <button
              className="button ghost"
              disabled={k <= 0}
              onClick={() => navigate(`hadith/${id}/${index.kitabs[k - 1].n}`, { replace: true })}
            >
              <Icon name="chevronRight" size={18} /> الباب السابق
            </button>
            <button
              className="button ghost"
              disabled={k < 0 || k >= index.kitabs.length - 1}
              onClick={() => navigate(`hadith/${id}/${index.kitabs[k + 1].n}`, { replace: true })}
            >
              الباب التالي <Icon name="chevronLeft" size={18} />
            </button>
          </div>
        </>
      )}
    </Shell>
  )
}

export function HadithList() {
  const { data, failed } = useHadith()
  return (
    <Shell title="الأربعون النووية">
      {failed ? (
        <p className="muted">تعذّر تحميل الأحاديث. أعد فتح التطبيق وهو متصل بالإنترنت مرة واحدة.</p>
      ) : !data ? (
        <p className="muted">جارٍ التحميل…</p>
      ) : (
        <>
          <section className="card hadith-intro">
            <span className="card-label">{data.book}</span>
            <p>
              أحاديث من الأربعين النووية، لكل حديث شرحه من «{data.sharh.split(' – ')[0]}» لابن دقيق العيد، ومصدره. أُثبت هنا
              ما راجعنا لفظه كلمةً كلمة في الكتب التي عزاه إليها النووي.
            </p>
          </section>
          <ul className="list">
            {data.hadiths.map((h) => (
              <li key={h.n}>
                <button className="row" onClick={() => navigate(`hadith/${h.n}`)}>
                  <span className="badge">{arabicDigits(h.n)}</span>
                  <span className="row-main">
                    <span className="row-title">{h.title}</span>
                    <span className="row-sub hadith-snippet">{opening(h.text)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Shell>
  )
}

export function HadithPage({ n }: { n: number }) {
  const { data, failed } = useHadith()
  const [note, setNote] = useState<string | null>(null)
  const list = data?.hadiths ?? []
  const k = list.findIndex((h) => h.n === n)
  const h = list[k]
  useEffect(() => {
    document.querySelector('.content')?.scrollTo(0, 0)
  }, [n])

  const share = async () => {
    if (!h) return
    const r = await shareHadith(h)
    setNote(r === 'copied' ? 'نُسخ الحديث ومصدره' : r === 'failed' ? 'تعذّرت المشاركة' : null)
    if (r !== 'shared') setTimeout(() => setNote(null), 2500)
  }

  return (
    <Shell title={h ? `الحديث ${arabicDigits(h.n)}` : 'الحديث'}>
      {failed ? (
        <p className="muted">تعذّر تحميل الأحاديث. أعد فتح التطبيق وهو متصل بالإنترنت مرة واحدة.</p>
      ) : !data ? (
        <p className="muted">جارٍ التحميل…</p>
      ) : !h ? (
        <p className="muted">هذا الحديث غير موجود.</p>
      ) : (
        <>
          <article className="card hadith-card">
            <h2 className="hadith-title">{h.title}</h2>
            <p className="hadith-text">{h.text}</p>
            <p className="hadith-source">
              {h.source}. <span className="muted">الأربعون النووية، الحديث {arabicDigits(h.n)}</span>
            </p>
            <div className="button-row">
              <button className="button secondary" onClick={share}>
                <Icon name="share" size={18} /> مشاركة الحديث
              </button>
              {note && <span className="muted">{note}</span>}
            </div>
          </article>

          <section className="hadith-sharh">
            <h3>الشرح</h3>
            {h.sharh.map((p, j) => (
              <p key={j}>{p}</p>
            ))}
            <p className="muted">{data.sharh}</p>
          </section>

          <div className="hadith-nav">
            <button
              className="button ghost"
              disabled={k <= 0}
              onClick={() => navigate(`hadith/${list[k - 1].n}`, { replace: true })}
            >
              <Icon name="chevronRight" size={18} /> السابق
            </button>
            <button
              className="button ghost"
              disabled={k >= list.length - 1}
              onClick={() => navigate(`hadith/${list[k + 1].n}`, { replace: true })}
            >
              التالي <Icon name="chevronLeft" size={18} />
            </button>
          </div>
        </>
      )}
    </Shell>
  )
}
