import { Fragment, type MouseEvent, type ReactNode, memo, useRef } from 'react'
import { useQuran } from '../lib/context'
import { useFitLines, useFitPage } from '../lib/fit'
import { type Mistake, setWirdMark, type WirdMark } from '../lib/hifz'
import { arabicDigits, hizbLabel } from '../lib/quran'
import type { HifzMode } from '../lib/store'
import { type TajweedData, pieces, runsOf } from '../lib/tajweed'
import { firstLetter, wordKey, words } from '../lib/words'
import { Icon } from './Icon'

/** What the reader does on the page it is showing. The pages beside it are only looked at while they slide past. */
export interface PageActions {
  onAyah: (i: number) => void
  /** Returns true when the tap was used up by the word itself (revealing it, or marking a mistake). */
  onWord: (key: string) => boolean
  onToast: (msg: string) => void
  onWirdDone: () => void
}

interface Props {
  page: number
  /** Position beside the page being read: 1 is the next page (to its left), -1 the previous one. */
  offset: number
  mode: HifzMode
  /** With the 15 lines of the printed mushaf, or as flowing text. */
  printed: boolean
  tajweed: TajweedData | null
  mistakes: Record<string, Mistake>
  showMistakes: boolean
  mark: WirdMark | null
  noted: Record<string, unknown>
  /** Today's wird, or the khatma, ends on this page. */
  wirdEnds: boolean
  selected: number | null
  playing: number | null
  revealed: Set<string>
  marks: Set<string>
  actions: PageActions | null
}

export const MushafPage = memo(function MushafPage(p: Props) {
  const q = useQuran()
  const { page, mode, mark, actions } = p
  const [first, end] = q.pageRange(page)
  const bodyRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLElement>(null)
  const marked = mark?.page === page

  const content = [page, p.tajweed ? 't' : '', p.wirdEnds ? 'w' : ''].join('/')
  useFitPage(bodyRef, pageRef, `${content}/${marked ? mark.ayah : ''}`, !p.printed)
  useFitLines(bodyRef, pageRef, content, p.printed)

  /** An ayah, or the part of it on one line. */
  const ayah = (i: number, all: string[], start = 0, end = all.length) => {
    const runs = p.tajweed ? runsOf(p.tajweed, i) : null
    let offset = 0
    for (let k = 0; k < start; k++) offset += all[k].length + 1
    return (
      <span
        key={`${i}-${start}`}
        data-ayah={i}
        className={'ayah' + (p.selected === i ? ' selected' : '') + (p.playing === i ? ' playing' : '')}
        onClick={(e) => {
          e.stopPropagation()
          actions?.onAyah(i)
        }}
      >
        {mark?.ayah === i && start === 0 && (
          <span className="wird-ribbon" title="علامة الورد" aria-label="علامة الورد">
            <Icon name="flag" size={20} />
          </span>
        )}
        {all.slice(start, end).map((w, n) => {
          const k = start + n
          const key = wordKey(i, k)
          const from = offset
          offset += w.length + 1
          const hidden = mode !== 'off' && !p.revealed.has(key)
          const m = p.mistakes[key]
          let cls = 'w'
          if (hidden) cls += mode === 'hide' ? ' hidden' : ' first'
          if (m && p.showMistakes) cls += ` mistake m${Math.min(m.n, 3)}`
          if (p.marks.has(key)) cls += ' marked'
          return (
            <Fragment key={k}>
              {n > 0 && ' '}
              <span
                className={cls}
                data-word={key}
                data-first={mode === 'first' ? firstLetter(w) : undefined}
                onClick={(e: MouseEvent) => {
                  if (actions?.onWord(key)) e.stopPropagation()
                }}
              >
                {runs && !hidden
                  ? pieces(q.text[i], runs, from, from + w.length).map((piece, n) =>
                      piece.cls ? (
                        <span key={n} className={`tj-${piece.cls}`}>
                          {piece.text}
                        </span>
                      ) : (
                        piece.text
                      ),
                    )
                  : w}
              </span>
            </Fragment>
          )
        })}
        {end === all.length && (
          <>
            {/* A no-break space keeps the ayah number on the same line as the last word. */}
            {'\u00A0'}
            <span className={'ayah-num' + (p.noted[i] ? ' noted' : '')}>{arabicDigits(q.ayahNo(i))}</span>
          </>
        )}
      </span>
    )
  }

  /** The page as flowing text, a paragraph for each surah on it. */
  const flowing = () => {
    const blocks: ReactNode[] = []
    let run: ReactNode[] = []
    const flush = () => {
      if (run.length) blocks.push(<p key={`r${blocks.length}`} className="ayat">{run}</p>)
      run = []
    }
    for (let i = first; i < end; i++) {
      if (q.ayahNo(i) === 1) {
        flush()
        const s = q.surahOf(i)
        blocks.push(
          <div key={`h${s}`} className="surah-opening">
            <SurahFrame surah={s} />
            {/* Al-Fatiha's first ayah is the basmala itself; At-Tawbah has none. */}
            {s !== 0 && s !== 8 && <p className="basmala quran-font">{q.text[0]}</p>}
          </div>,
        )
      }
      run.push(ayah(i, words(q.text[i])), ' ')
    }
    flush()
    return blocks
  }

  const printed = () => {
    const lines = q.lines(page)
    return (
      <div className={'mlines' + (lines.length === 8 ? ' opening' : '')}>
        {lines.map((line, k) => (
          <div key={k} className="mline">
            {line.kind === 'surah' ? (
              <SurahFrame surah={line.surah} />
            ) : line.kind === 'basmala' ? (
              <span className="basmala quran-font">{q.text[0]}</span>
            ) : (
              <span className="mline-text" data-middle={line.middle || undefined}>
                {line.pieces.map((x, n) => (
                  <Fragment key={n}>
                    {n > 0 && ' '}
                    {ayah(x.ayah, words(q.text[x.ayah]), x.from, x.to)}
                  </Fragment>
                ))}
              </span>
            )}
          </div>
        ))}
      </div>
    )
  }

  const quarter = q.hizbQuarterOf(end - 1)
  const quarterStarts = q.hizbQuarterStart(quarter) >= first

  return (
    <section
      className={'mushaf-page' + (p.offset === 0 ? ' current' : '')}
      style={{ transform: `translateX(calc(${-p.offset} * (100% + var(--page-gap))))` }}
      inert={p.offset !== 0}
    >
      <header className="page-head">
        <span className="page-surah quran-font">{q.surahs[q.surahOf(first)].name}</span>
        <Icon name="tune" size={16} />
        <span className="page-juz">
          الجزء {arabicDigits(q.juzOf(first))}
          <button
            className={'page-mark' + (marked ? ' on' : '')}
            aria-label="ضع علامة الورد على هذه الصفحة"
            aria-pressed={marked}
            onClick={(e) => {
              e.stopPropagation()
              if (marked) return actions?.onToast('علامة الورد على هذه الصفحة')
              setWirdMark(first, page)
              actions?.onToast('وُضعت علامة الورد على هذه الصفحة')
            }}
          >
            <Icon name={marked ? 'bookmarkFilled' : 'bookmark'} size={20} />
          </button>
        </span>
      </header>
      <div className="page-body" ref={bodyRef}>
        <article className={'page' + (p.printed ? ' printed' : '')} ref={pageRef}>
          {p.printed ? printed() : flowing()}
          {p.wirdEnds && (
            <button
              className="button wide wird-done"
              onClick={(e) => {
                e.stopPropagation()
                actions?.onWirdDone()
              }}
            >
              <Icon name="check" /> {page === q.pageCount ? 'أتممت الختمة' : 'أتممت ورد اليوم'}
            </button>
          )}
        </article>
      </div>
      {/* On the outer edge, as in a printed mushaf: right-hand pages have odd numbers. */}
      <footer className={'page-foot' + (page % 2 ? '' : ' left')}>
        <span className="page-plate">
          <span className={'page-hizb' + (quarterStarts ? ' starts' : '')}>{hizbLabel(quarter)}</span>
          <b>{arabicDigits(page)}</b>
        </span>
      </footer>
    </section>
  )
})

function SurahFrame({ surah }: { surah: number }) {
  const s = useQuran().surahs[surah]
  return (
    <div className="surah-frame">
      <span className="surah-frame-side">{s.meccan ? 'مكية' : 'مدنية'}</span>
      <span className="surah-frame-name quran-font">{s.name}</span>
      <span className="surah-frame-side">{arabicDigits(s.ayahs)} آية</span>
    </div>
  )
}
