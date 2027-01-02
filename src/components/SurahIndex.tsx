import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQuran } from '../lib/context'
import { arabicDigits } from '../lib/quran'
import { indexByJuz, matchSurahs } from '../lib/surahIndex'
import { Icon } from './Icon'
import { CLOSE_MS, useClosing, useDragDown } from './Sheet'
import { t } from '../lib/i18n'

interface Props {
  /** The page being read: its surah and juz are marked, and the list opens there. */
  page: number
  onPick: (page: number) => void
  onClose: () => void
}

/**
 * The index of surahs, over the page: each juz with the surahs that begin in it, the current one marked and in view,
 * and a search by name or number. Its large title shrinks into the bar as the list scrolls.
 */
export function SurahIndex({ page, onPick, onClose }: Props) {
  const q = useQuran()
  const groups = useMemo(() => indexByJuz(q), [q])
  const [first] = q.pageRange(page)
  const current = q.surahOf(first)
  const currentJuz = q.juzOf(first)
  const [query, setQuery] = useState('')
  const found = query.trim() ? matchSurahs(q, query) : null

  const [closing, close] = useClosing(onClose)
  const sheet = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const here = useRef<HTMLButtonElement>(null)
  const drag = useDragDown(sheet, close)

  const shrink = () => {
    const y = list.current?.scrollTop ?? 0
    head.current?.style.setProperty('--shrink', String(Math.min(1, Math.max(0, y / 56))))
  }

  // Open at the surah being read, a little below the top so the juz above it shows.
  useLayoutEffect(() => {
    const row = here.current
    const box = list.current
    if (row && box) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight * 0.3)
    shrink()
  }, [])

  const pick = (p: number) => {
    close()
    // The sheet slides away first, then the pages turn to the surah.
    setTimeout(() => onPick(p), Math.min(140, CLOSE_MS))
  }

  const row = (s: number) => {
    const info = q.surahs[s]
    const p = q.pageOf(q.surahStarts[s])
    const isHere = s === current
    return (
      <button key={s} ref={isHere ? here : undefined} className={'index-row' + (isHere ? ' here' : '')} onClick={() => pick(p)}>
        <span className="badge">{arabicDigits(s + 1)}</span>
        <span className="row-main">
          <span className="row-title quran-font">{info.name}</span>
          <span className="row-sub">
            {info.meccan ? t('مكية') : t('مدنية')} • {arabicDigits(info.ayahs)} {t('آية')}</span>
        </span>
        {isHere && <span className="here-mark">{t('أنت هنا')}</span>}
        <span className="row-end">{t('ص')}{' '}{arabicDigits(p)}</span>
      </button>
    )
  }

  return (
    <div className={'backdrop' + (closing ? ' closing' : '')} onClick={close}>
      <div ref={sheet} className="modal-sheet index-sheet" role="dialog" aria-label={t('فهرس السور')} onClick={(e) => e.stopPropagation()}>
        <div ref={head} className="index-head">
          <div className="index-bar" {...drag}>
            <span className="grabber" aria-hidden="true" />
            <span className="index-small-title">{t('فهرس السور')}</span>
            <button className="icon-button" aria-label={t('إغلاق')} onClick={close}>
              <Icon name="close" />
            </button>
          </div>
          <h2 className="index-large-title">{t('فهرس السور')}</h2>
          <input
            className="input index-search"
            type="search"
            placeholder={t('ابحث باسم السورة أو رقمها')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('ابحث عن سورة')}
          />
        </div>
        <div ref={list} className="index-list" onScroll={shrink}>
          {found ? (
            found.length ? (
              <div className="index-group">{found.map(row)}</div>
            ) : (
              <p className="empty">{t('لا توجد سورة بهذا الاسم')}</p>
            )
          ) : (
            groups.map((g) => (
              <section key={g.juz} className="index-group">
                <button className={'juz-head' + (g.juz === currentJuz ? ' here' : '')} onClick={() => pick(g.page)}>
                  <span>{t('الجزء')}{' '}{arabicDigits(g.juz)}</span>
                  <span className="row-end">{t('ص')}{' '}{arabicDigits(g.page)}</span>
                </button>
                {g.surahs.map(row)}
                {g.surahs.length === 0 && (
                  <span className="juz-continues">{t('تتمة')}{' '}{q.surahs[q.surahOf(q.juzStart(g.juz))].name}</span>
                )}
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
