import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { MushafPage, type PageActions } from '../components/MushafPage'
import { ScrollColumn } from '../components/ScrollColumn'
import { Sheet } from '../components/Sheet'
import { QuranContext } from '../lib/context'
import { EDITIONS, editionById, editionFont, loadEdition } from '../lib/editions'
import { arabicDigits, type Quran } from '../lib/quran'
import { back, navigate } from '../lib/router'
import { createStore, readerPrefs, useStore } from '../lib/store'
import { usePageSwipe } from '../lib/swipe'
import { t } from '../lib/i18n'

/** The last page read in each riwaya. */
const editionPages = createStore<Record<string, number>>('lawh:edition-pages', {})

export function EditionList() {
  const pages = useStore(editionPages)
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('روايات المصحف')}</h1>
      </header>
      <main className="content">
        <section className="card hadith-intro">
          <p>
            {t('المصحف بروايات أخرى غير حفص، من الإصدار الرسمي لمجمع الملك فهد لطباعة المصحف الشريف، بخط كل رواية ورسمها وترقيم آياتها وصفحاتها، دون أي تعديل. للقراءة فقط: العلامات والورد والحفظ والاستماع تبقى مع مصحف حفص.')}</p>
          <p className="muted">{t('تُحمَّل كل رواية من موقع التطبيق أول مرة تفتحها (نحو ٧٥٠ ك.ب)، ثم تعمل بدون إنترنت.')}</p>
        </section>
        <ul className="list">
          {EDITIONS.map((e) => (
            <li key={e.id}>
              <button className="row" onClick={() => navigate(`edition/${e.id}/${pages[e.id] ?? 1}`)}>
                <span className="badge">
                  <Icon name="book" size={18} />
                </span>
                <span className="row-main">
                  <span className="row-title">{t('رواية')}{' '}{e.name}</span>
                  <span className="row-sub">{e.where}</span>
                </span>
                {pages[e.id] && <span className="row-end">{t('ص')}{' '}{arabicDigits(pages[e.id])}</span>}
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}

export function EditionReader({ id, page }: { id: string; page: number }) {
  const edition = editionById(id)
  const [q, setQ] = useState<Quran | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!edition) return
    loadEdition(id).then(setQ, () => setFailed(true))
  }, [id])

  if (!edition || failed) {
    return (
      <div className="screen">
        <header className="topbar">
          <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
            <Icon name="chevronRight" />
          </button>
          <h1 className="topbar-title">{t('روايات المصحف')}</h1>
        </header>
        <main className="content">
          <p className="muted">
            {edition ? t('تعذّر تحميل هذه الرواية. افتحها مرة وأنت متصل بالإنترنت، ثم تعمل بدونه.') : t('هذه الرواية غير موجودة.')}
          </p>
        </main>
      </div>
    )
  }
  if (!q) {
    return (
      <main className="center-screen">
        <p className="muted">{t('جارٍ تحميل رواية')}{' '}{edition.name}…</p>
      </main>
    )
  }
  return (
    <QuranContext.Provider value={q}>
      <EditionPages id={id} name={edition.name} page={Math.min(Math.max(page, 1), q.pageCount)} q={q} />
    </QuranContext.Provider>
  )
}

const NONE: Set<string> = new Set()

function EditionPages({ id, name, page, q }: { id: string; name: string; page: number; q: Quran }) {
  const prefs = useStore(readerPrefs)
  const [chrome, setChrome] = useState(false)
  const [indexOpen, setIndexOpen] = useState(false)
  const [ready, setReady] = useState<number[]>([])
  const trackRef = useRef<HTMLDivElement>(null)
  const scrolling = prefs.scroll

  useEffect(() => {
    editionPages.set((p) => ({ ...p, [id]: page }))
    const t = setTimeout(() => setReady([page - 1, page + 1]), 360)
    return () => clearTimeout(t)
  }, [page])

  const goTo = (p: number) => {
    if (p < 1 || p > q.pageCount || p === page) return
    navigate(`edition/${id}/${p}`, { replace: true })
  }
  const swipe = usePageSwipe(trackRef, {
    page,
    pageCount: q.pageCount,
    onDrag: () => setReady([page - 1, page + 1]),
    onTurn: (p) => {
      setChrome(false)
      goTo(p)
    },
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goTo(page + 1)
      else if (e.key === 'ArrowRight') goTo(page - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const actions = useMemo<PageActions>(
    () => ({ onAyah: () => {}, onWord: () => false, onToast: () => {}, onWirdDone: () => {}, onIndex: () => setIndexOpen(true) }),
    [],
  )
  const props = (p: number) => ({
    page: p,
    mode: 'off' as const,
    printed: false,
    tajweed: null,
    mistakes: {},
    showMistakes: false,
    mark: null,
    noted: {},
    wirdEnds: false,
    selected: null,
    playing: null,
    revealed: NONE,
    marks: NONE,
    actions: p === page ? actions : null,
  })
  const [first] = q.pageRange(page)
  const pages = [page, ...ready.filter((p) => Math.abs(p - page) === 1 && p >= 1 && p <= q.pageCount)].sort((a, b) => a - b)

  return (
    <div className={'reader edition-reader' + (chrome ? ' chrome' : '')} style={{ '--edition-font': `'${editionFont(id)}'` } as CSSProperties}>
      <header className={'reader-bar' + (chrome ? '' : ' hidden')}>
        <button className="glass-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <button className="glass-title" aria-label={t('فهرس السور')} onClick={() => setIndexOpen(true)}>
          <span className="glass-title-name quran-font">{q.surahs[q.surahOf(first)].name}</span>
          <span className="reader-meta">
            {t('رواية')}{' '}{name} {t('• الجزء')}{' '}{arabicDigits(q.juzOf(first))}
          </span>
          <Icon name="chevronDown" size={16} />
        </button>
        <button className="glass-button" aria-label={t('الروايات')} onClick={() => navigate('editions', { replace: true })}>
          <Icon name="book" size={20} />
        </button>
      </header>

      <div
        className={'page-view' + (scrolling ? ' scroll-mode' : '')}
        onTouchStart={scrolling ? undefined : swipe.onTouchStart}
        onTouchMove={scrolling ? undefined : swipe.onTouchMove}
        onTouchEnd={scrolling ? undefined : swipe.onTouchEnd}
        onTouchCancel={scrolling ? undefined : swipe.onTouchCancel}
        onClickCapture={(e) => !scrolling && swipe.wasDragged() && e.stopPropagation()}
        onClick={() => setChrome((c) => !c)}
      >
        {scrolling ? (
          <ScrollColumn
            page={page}
            count={q.pageCount}
            onPage={goTo}
            render={(p, top, height) => (
              <MushafPage key={p} offset={0} stacked={{ top, height, current: p === page }} {...props(p)} />
            )}
          />
        ) : (
          <div className="page-track" ref={trackRef}>
            {pages.map((p) => (
              <MushafPage key={p} offset={p - page} {...props(p)} />
            ))}
          </div>
        )}
      </div>

      <div className="bottom-stack floating" onClick={(e) => e.stopPropagation()}>
        <div className={'floating-bars' + (chrome ? '' : ' hidden')}>
          <nav className="pager" dir="rtl">
            <button className="icon-button" aria-label={t('الصفحة السابقة')} onClick={() => goTo(page - 1)} disabled={page <= 1}>
              <Icon name="chevronRight" />
            </button>
            <span className="pager-mid">
              <span className="pager-label">
                {t('صفحة {0} من {1}', arabicDigits(page), arabicDigits(q.pageCount))}
              </span>
              <span className="position-line" aria-hidden="true">
                <i style={{ width: `${(page / q.pageCount) * 100}%` }} />
              </span>
            </span>
            <button className="icon-button" aria-label={t('الصفحة التالية')} onClick={() => goTo(page + 1)} disabled={page >= q.pageCount}>
              <Icon name="chevronLeft" />
            </button>
          </nav>
        </div>
      </div>

      {indexOpen && (
        <Sheet title={t('فهرس السور • رواية {0}', name)} onClose={() => setIndexOpen(false)}>
          {(close) => (
            <ul className="list edition-index">
              {q.surahs.map((s, i) => {
                const p = q.pageOf(q.surahStarts[i])
                return (
                  <li key={i}>
                    <button
                      className="row"
                      onClick={() => {
                        close()
                        setChrome(false)
                        goTo(p)
                      }}
                    >
                      <span className="badge">{arabicDigits(i + 1)}</span>
                      <span className="row-main">
                        <span className="row-title quran-font">{s.name}</span>
                        <span className="row-sub">{arabicDigits(s.ayahs)} {t('آية')}</span>
                      </span>
                      <span className="row-end">{t('ص')}{' '}{arabicDigits(p)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Sheet>
      )}
    </div>
  )
}
