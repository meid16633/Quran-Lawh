import { type CSSProperties, Fragment, type MouseEvent, type ReactNode, memo, useRef } from 'react'
import { useQuran } from '../lib/context'
import { useFitLines, useFitPage } from '../lib/fit'
import { type Mistake, setWirdMark, type WirdMark } from '../lib/hifz'
import { arabicDigits, hizbLabel, mushafDigits } from '../lib/quran'
import type { HifzMode } from '../lib/store'
import { type TajweedData, pieces, runsOf } from '../lib/tajweed'
import { firstLetter, wordKey, words } from '../lib/words'
import { Icon } from './Icon'
import { NextPrayer } from './NextPrayer'
import { t } from '../lib/i18n'

/** What the reader does on the page it is showing. The pages beside it are only looked at while they slide past. */
export interface PageActions {
  onAyah: (i: number) => void
  /** Returns true when the tap was used up by the word itself (revealing it, or marking a mistake). */
  onWord: (key: string) => boolean
  onToast: (msg: string) => void
  onWirdDone: () => void
  /** The surah's name at the top of the page opens the index. */
  onIndex?: () => void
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
  /** Font scale chosen with the side slider: 1 keeps the whole page on screen, more makes the text larger and scroll. */
  scale?: number
  /** Leaves room in the footer for the small player beside the page number. */
  roomyFoot?: boolean
  /** A copy shown small (the way back to an earlier page): nothing on it can be touched. */
  mini?: boolean
  /** Vertical scrolling: the page lies at this height in a column of pages, instead of beside the one being read. */
  stacked?: { top: number; height: number; current: boolean }
}

export const MushafPage = memo(function MushafPage(p: Props) {
  const q = useQuran()
  const { page, mode, mark, actions } = p
  const [first, end] = q.pageRange(page)
  const bodyRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLElement>(null)
  const marked = mark?.page === page
  const scale = p.scale ?? 1
  const scaled = scale > 1

  const edition = q.edition
  const content = [edition?.id ?? '', page, p.tajweed ? 't' : '', p.wirdEnds ? 'w' : ''].join('/')
  useFitPage(bodyRef, pageRef, `${content}/${marked ? mark.ayah : ''}`, !p.printed && !scaled)
  useFitLines(bodyRef, pageRef, content, p.printed && !scaled)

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
          <span className="wird-ribbon" title={t('علامة الورد')} aria-label={t('علامة الورد')}>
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
            <span className={'ayah-num' + (p.noted[i] ? ' noted' : '')}>{mushafDigits(q.ayahNo(i))}</span>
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
            {/* Al-Fatiha's first ayah is the basmala itself (in Hafs and some riwayat); At-Tawbah has none. */}
            {(s !== 0 || !q.basmalaCounted) && s !== 8 && <Basmala text={q.basmala} block />}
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
              <Basmala text={q.basmala} />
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
      className={
        'mushaf-page' +
        ((p.stacked ? p.stacked.current : p.offset === 0 && !p.mini) ? ' current' : '') +
        (p.stacked ? ' stacked' : '') +
        (p.roomyFoot ? ' roomy-foot' : '')
      }
      style={
        p.stacked
          ? { top: p.stacked.top, height: p.stacked.height }
          : { transform: `translateX(calc(${-p.offset} * (100% + var(--page-gap))))` }
      }
      inert={p.stacked ? false : p.offset !== 0 || p.mini}
    >
      <header className="page-head">
        <span className="page-surah">
          <button
            className="page-surah-name quran-font"
            aria-label={t('فهرس السور')}
            onClick={(e) => {
              e.stopPropagation()
              actions?.onIndex?.()
            }}
          >
            {q.surahs[q.surahOf(first)].name}
          </button>
        </span>
        {edition ? (
          <span className="page-edition">{edition.name}</span>
        ) : (p.stacked ? p.stacked.current : p.offset === 0 && !p.mini) ? (
          <NextPrayer />
        ) : (
          <Icon name="tune" size={16} />
        )}
        <span className="page-juz">
          {t('الجزء')}{' '}{arabicDigits(q.juzOf(first))}
          {!edition && <button
            className={'page-mark' + (marked ? ' on' : '')}
            aria-label={t('ضع علامة الورد على هذه الصفحة')}
            aria-pressed={marked}
            onClick={(e) => {
              e.stopPropagation()
              if (marked) return actions?.onToast(t('علامة الورد على هذه الصفحة'))
              setWirdMark(first, page)
              actions?.onToast(t('وُضعت علامة الورد على هذه الصفحة'))
            }}
          >
            <Icon name={marked ? 'bookmarkFilled' : 'bookmark'} size={20} />
          </button>}
        </span>
      </header>
      <div className={'page-body' + (scaled ? ' overflowing scaled' : '')} ref={bodyRef}>
        <article
          className={'page' + (p.printed && !scaled ? ' printed' : '') + (scaled ? ' scaled' : '')}
          style={scaled ? ({ '--scale': scale } as CSSProperties) : undefined}
          ref={pageRef}
        >
          {p.printed && !scaled ? printed() : flowing()}
          {p.wirdEnds && (
            <button
              className="button wide wird-done"
              onClick={(e) => {
                e.stopPropagation()
                actions?.onWirdDone()
              }}
            >
              <Icon name="check" /> {page === q.pageCount ? t('أتممت الختمة') : t('أتممت ورد اليوم')}
            </button>
          )}
        </article>
      </div>
      {/* On the outer edge, as in a printed mushaf: right-hand pages have odd numbers. */}
      <footer className={'page-foot' + (page % 2 ? '' : ' left')}>
        <span className="page-plate">
          <PageMedallion page={page} />
          {!edition && <span className={'page-hizb' + (quarterStarts ? ' starts' : '')}>{hizbLabel(quarter)}</span>}
        </span>
      </footer>
    </section>
  )
})

/**
 * The band at the head of a surah: a cartouche with pointed ends and a small eight-pointed star in each, drawn in
 * three parts so that the ends keep their shape however wide the line is.
 */
function SurahFrame({ surah }: { surah: number }) {
  const s = useQuran().surahs[surah]
  return (
    <div className="surah-frame">
      <FrameEnd />
      <div className="surah-frame-mid">
        <svg className="surah-frame-band" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="16" width="100" height="68" className="fill" />
          <path d="M0 8H100M0 16H100M0 84H100M0 92H100" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="surah-frame-side">{s.meccan ? 'مكية' : 'مدنية'}</span>
        <span className="surah-frame-name quran-font">{s.name}</span>
        <span className="surah-frame-side">{mushafDigits(s.ayahs)} آية</span>
      </div>
      <FrameEnd flip />
    </div>
  )
}

/** Eight-pointed star (two squares, one turned) around (cx, cy). */
function star(cx: number, cy: number, r: number): string {
  const pts = (turn: number) =>
    [0, 1, 2, 3].map((k) => {
      const a = turn + (k * Math.PI) / 2
      return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`
    })
  const square = (turn: number) => `M${pts(turn).join('L')}Z`
  return square(0) + square(Math.PI / 4)
}

const FRAME_STAR = star(25, 50, 12)
const FRAME_DOT = star(25, 50, 4.5)

function FrameEnd({ flip = false }: { flip?: boolean }) {
  return (
    <svg className={'surah-frame-end' + (flip ? ' flip' : '')} viewBox="0 0 60 100" aria-hidden="true">
      <path className="fill" d="M0 16H26L48 50L26 84H0Z" />
      <path d="M0 8H30L58 50L30 92H0M0 16H26L48 50L26 84H0" />
      <path className="star" d={FRAME_STAR} />
      <path className="dot" d={FRAME_DOT} />
    </svg>
  )
}

/** The basmala between two small ornaments. */
function Basmala({ text, block = false }: { text: string; block?: boolean }) {
  const Tag = block ? 'p' : 'span'
  return (
    <Tag className="basmala quran-font">
      <Flourish />
      <span className="basmala-text">{text}</span>
      <Flourish flip />
    </Tag>
  )
}

function Flourish({ flip = false }: { flip?: boolean }) {
  return (
    <svg className={'flourish' + (flip ? ' flip' : '')} viewBox="0 0 40 12" aria-hidden="true">
      <path d="M2 6H26" />
      <path className="leaf" d="M26 6L31 2.5L36 6L31 9.5Z" />
      <circle cx="38.5" cy="6" r="1.4" />
    </svg>
  )
}

const MEDALLION = star(20, 20, 17)

/** The page number in an eight-pointed medallion. */
function PageMedallion({ page }: { page: number }) {
  return (
    <span className="page-medallion">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d={MEDALLION} />
        <circle cx="20" cy="20" r="11.5" />
      </svg>
      <b>{mushafDigits(page)}</b>
    </span>
  )
}
