import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { type HadithBook, loadHadith, shareHadith } from '../lib/hadith'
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

export function HadithList() {
  const { data, failed } = useHadith()
  return (
    <Shell title="الأحاديث">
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
