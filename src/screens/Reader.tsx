import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AyahStudy, type StudyTab } from '../components/AyahStudy'
import { Icon } from '../components/Icon'
import { MushafPage, type PageActions } from '../components/MushafPage'
import { FontSlider } from '../components/FontSlider'
import { MiniPlayer } from '../components/MiniPlayer'
import { PlayerBar } from '../components/PlayerBar'
import { PlayerSheet } from '../components/PlayerSheet'
import { ReturnThumb } from '../components/ReturnThumb'
import { SurahIndex } from '../components/SurahIndex'
import { ReciteBar } from '../components/ReciteBar'
import { ShareImage } from '../components/ShareImage'
import { CLOSE_MS, Sheet, useClosing } from '../components/Sheet'
import { TajweedGuide } from '../components/TajweedGuide'
import { count, mistakesWord } from '../lib/arabic'
import { useQuran } from '../lib/context'
import { dayNumber } from '../lib/dates'
import {
  addMistake,
  gradePage,
  khatma,
  markMemorized,
  memorized,
  mistakes,
  pageFinished,
  pageTurnedBack,
  removeMistake,
  setWirdMark,
  unmarkMemorized,
  wirdMark,
} from '../lib/hifz'
import { khatmaStatus } from '../lib/khatma'
import { notes } from '../lib/notes'
import { player, playerSettings, playerState } from '../lib/player'
import { arabicDigits } from '../lib/quran'
import { back, navigate } from '../lib/router'
import { type Grade, suggestGrade } from '../lib/srs'
import { type SimilarData, loadSimilar } from '../lib/study'
import { bookmarks, lastRead, readerPrefs, returnTrail, toggleBookmark, useStore } from '../lib/store'
import { flipSheets } from '../lib/surahIndex'
import { usePageSwipe } from '../lib/swipe'
import { type TajweedData, loadTajweed } from '../lib/tajweed'
import { wordKey, words } from '../lib/words'

interface Props {
  page: number
  highlight: number | null
  review: boolean
}

const NONE: Set<string> = new Set()

export function Reader({ page, highlight, review }: Props) {
  const q = useQuran()
  const [first, end] = q.pageRange(page)
  const prefs = useStore(readerPrefs)
  const mistakeMap = useStore(mistakes)
  const memo = useStore(memorized)
  const plan = useStore(khatma)
  const pstate = useStore(playerState)
  const psettings = useStore(playerSettings)
  const trailState = useStore(returnTrail)
  // The mushaf opens full screen; a tap shows the bars.
  const [chrome, setChrome] = useState(false)
  const [selected, setSelected] = useState<number | null>(highlight)
  const [toast, setToast] = useState<string | null>(null)
  const [revealed, setRevealed] = useState<Set<string>>(NONE)
  const [pen, setPen] = useState(false)
  const [marks, setMarks] = useState<Set<string>>(NONE)
  const [grading, setGrading] = useState(false)
  const [study, setStudy] = useState<{ index: number; tab: StudyTab } | null>(null)
  const [sharing, setSharing] = useState<number | null>(null)
  const [similar, setSimilar] = useState<SimilarData | null>(null)
  const [tajweed, setTajweed] = useState<TajweedData | null>(null)
  const [guide, setGuide] = useState(false)
  const [reciting, setReciting] = useState(false)
  const [indexOpen, setIndexOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [playerOpen, setPlayerOpen] = useState(false)
  // A far jump under way: the sheets flying past between the page left and the one arrived at.
  const [flight, setFlight] = useState<{ from: number; to: number; sheets: number } | null>(null)
  const noteMap = useStore(notes)
  const mark = useStore(wirdMark)
  const trackRef = useRef<HTMLDivElement>(null)

  // A new page starts clean.
  const [shown, setShown] = useState(page)
  if (shown !== page) {
    setShown(page)
    setSelected(highlight)
    setRevealed(NONE)
    setMarks(NONE)
    setPen(false)
    setGrading(false)
    setStudy(null)
    setSharing(null)
    setReciting(false)
  }

  // Opened on another page than the one read last (from the index, a search, a bookmark): keep the way back to it.
  // The last page is read before the effect below records this one in its place.
  const [entry] = useState(() => lastRead.get()?.page ?? null)
  useLayoutEffect(() => {
    returnTrail.set(entry && Math.abs(entry - page) > 1 ? { page: entry, turns: 0 } : null)
  }, [])

  // The pages beside this one, prepared while nothing moves (laying out a page takes a moment).
  const [ready, setReady] = useState<number[]>([])
  const prepare = useCallback(() => setReady([page + 1, page - 1]), [page])
  useEffect(() => {
    const t = setTimeout(prepare, 360)
    return () => clearTimeout(t)
  }, [prepare])

  useEffect(() => {
    loadSimilar().then(setSimilar, () => {})
  }, [])

  useEffect(() => {
    if (prefs.tajweed) loadTajweed().then(setTajweed, () => showToast('تعذّر تحميل ألوان التجويد'))
  }, [prefs.tajweed])

  const toggleTajweed = () => {
    const on = !prefs.tajweed
    readerPrefs.set((p) => ({ ...p, tajweed: on, tajweedGuideSeen: true }))
    if (on && !prefs.tajweedGuideSeen) setGuide(true)
    else showToast(on ? 'ألوان التجويد ظاهرة' : 'أُخفيت ألوان التجويد')
  }

  const mode = prefs.hifz
  // Scrolling down through the pages: each page is the whole page as in page mode, one under the other.
  const scrolling = prefs.scroll
  const scale = prefs.scale > 1 && !scrolling ? prefs.scale : 1
  const playing = pstate.status !== 'idle' && pstate.pos && !pstate.pos.basmala ? pstate.pos.i : null
  const suffix = review ? '?review=1' : ''

  const goTo = (p: number) => {
    if (p < 1 || p > q.pageCount) return
    if (p === page + 1) pageFinished(page, q.pageRange(p)[0])
    else if (p === page - 1) pageTurnedBack(page, q.pageRange(p)[0])
    // Reading on from where the index brought you: after a few pages the way back is no longer needed.
    const trail = returnTrail.get()
    if (trail) returnTrail.set(trail.turns >= 2 || trail.page === p ? null : { ...trail, turns: trail.turns + 1 })
    navigate(`read/${p}${suffix}`, { replace: true })
  }

  /** Goes to a page far from this one, the pages in between flying past; `trailTo` is the way back offered there. */
  const jumpTo = (p: number, trailTo: number | null = page) => {
    if (p === page || p < 1 || p > q.pageCount) return
    setChrome(false)
    setSelected(null)
    returnTrail.set(trailTo === null || trailTo === p ? null : { page: trailTo, turns: 0 })
    const count = scrolling ? 0 : flipSheets(page, p)
    if (count && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      swipe.flyTo(count)
      setFlight({ from: page, to: p, sheets: count })
    }
    navigate(`read/${p}${suffix}`, { replace: true })
  }

  useEffect(() => {
    if (!flight) return
    const t = setTimeout(() => setFlight(null), 520 + flight.sheets * 110)
    return () => clearTimeout(t)
  }, [flight])

  const showToast = (msg: string, ms = 1800) => {
    setToast(msg)
    setTimeout(() => setToast(null), ms)
  }

  // With the bars hidden, tell a first-time reader once how to get them.
  useEffect(() => {
    if (prefs.tapHintSeen) return
    readerPrefs.set((p) => ({ ...p, tapHintSeen: true }))
    showToast('اضغط على الصفحة لإظهار الأدوات', 3500)
  }, [])

  useEffect(() => {
    lastRead.set({ page, at: Date.now() })
    if (review && readerPrefs.get().hifz === 'off') readerPrefs.set((p) => ({ ...p, hifz: p.lastHifz }))
  }, [page, review])

  useEffect(() => {
    if (highlight !== null) show(`[data-ayah="${highlight}"]`, 'center')
  }, [highlight])

  // Follow the recitation: turn to its page and keep the ayah in view.
  useEffect(() => {
    if (playing === null || !psettings.follow) return
    const p = q.pageOf(playing)
    if (p !== page) navigate(`read/${p}${suffix}`, { replace: true })
    else show(`[data-ayah="${playing}"]`)
  }, [playing])

  // Arabic mushaf: the next page is to the left.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (indexOpen || toolsOpen) return
      if (e.key === 'ArrowLeft') goTo(page + 1)
      else if (e.key === 'ArrowRight') goTo(page - 1)
      else return
      if (scrolling) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const swipe = usePageSwipe(trackRef, {
    page,
    pageCount: q.pageCount,
    onDrag: prepare,
    onTurn: (p) => {
      setChrome(false)
      goTo(p)
    },
  })

  // ---- memorization ----
  const pageWords: string[][] = []
  for (let i = first; i < end; i++) pageWords.push(words(q.text[i]))
  const isHidden = (key: string) => mode !== 'off' && !revealed.has(key)

  const reveal = (keys: string[]) => setRevealed((prev) => new Set([...prev, ...keys]))

  const firstHidden = (): [number, number] | null => {
    for (let a = 0; a < pageWords.length; a++)
      for (let w = 0; w < pageWords[a].length; w++) if (isHidden(wordKey(first + a, w))) return [first + a, w]
    return null
  }

  const revealNextWord = () => {
    const next = firstHidden()
    if (!next) return showToast('ظهرت الصفحة كلها')
    const key = wordKey(...next)
    reveal([key])
    show(`[data-word="${key}"]`)
  }

  const revealNextAyah = () => {
    const next = firstHidden()
    if (!next) return showToast('ظهرت الصفحة كلها')
    const [a] = next
    reveal(pageWords[a - first].map((_, w) => wordKey(a, w)))
    show(`[data-ayah="${a}"]`)
  }

  const toggleMark = (key: string) => {
    if (marks.has(key)) {
      removeMistake(key)
      setMarks((m) => new Set([...m].filter((k) => k !== key)))
    } else {
      addMistake(key)
      setMarks((m) => new Set([...m, key]))
      navigator.vibrate?.(15)
    }
  }

  // The page keeps the same callbacks from one render to the next, so the ones beside it are not drawn again.
  const handlers: PageActions = {
    onAyah(i) {
      if (pen) return
      setChrome(false)
      setSelected(selected === i ? null : i)
    },
    onWord(key) {
      if (pen) toggleMark(key)
      else if (isHidden(key)) reveal([key])
      else return false
      return true
    },
    onToast: showToast,
    onWirdDone() {
      pageFinished(page, page < q.pageCount ? q.pageRange(page + 1)[0] : null)
      showToast(page === q.pageCount ? 'ختمت القرآن، تقبّل الله منك' : 'أتممت ورد اليوم، بارك الله فيك')
    },
    onIndex() {
      setSelected(null)
      setIndexOpen(true)
    },
  }
  const latest = useRef(handlers)
  latest.current = handlers
  const actions = useMemo<PageActions>(
    () => ({
      onAyah: (i) => latest.current.onAyah(i),
      onWord: (key) => latest.current.onWord(key),
      onToast: (msg) => latest.current.onToast(msg),
      onWirdDone: () => latest.current.onWirdDone(),
      onIndex: () => latest.current.onIndex?.(),
    }),
    [],
  )

  const setMode = (hifz: 'off' | 'hide' | 'first') => {
    readerPrefs.set((p) => ({ ...p, hifz, lastHifz: hifz === 'off' ? p.lastHifz : hifz }))
    setRevealed(new Set())
    if (hifz === 'off') setPen(false)
  }

  const headerSurah = q.surahs[q.surahOf(first)]
  const isMemorized = Boolean(memo[page])
  const wird = plan ? khatmaStatus(plan, dayNumber()) : null
  const wirdEndsOn = (p: number) =>
    Boolean(wird && !wird.doneToday && p === plan!.progress + 1 && (p === wird.to || p === q.pageCount))
  const playerActive = pstate.status !== 'idle'
  // Memorization tools in use keep their place beside the page; everything else floats over it for a moment.
  const tools = mode !== 'off' || reciting
  const showBar = chrome || selected !== null || mode !== 'off'
  // While reading with the bars hidden, the player shrinks to a small one beside the page number.
  const mini = playerActive && !tools && !chrome && selected === null
  const printed = prefs.printed && q.hasLines
  const trail = trailState && trailState.page !== page ? trailState : null
  // How far the khatma has come, drawn as a ring around its button.
  const khatmaDone = wird ? Math.min(1, wird.percent / 100) : null

  const pages = [page, ...ready.filter((p) => Math.abs(p - page) === 1 && p >= 1 && p <= q.pageCount)].sort((a, b) => a - b)
  const flying = flight && flight.to === page ? flight : null
  // Arriving from a higher page the pages in between lie to the left (positive offsets), from a lower one to the right.
  const dir = flying ? Math.sign(flying.to - flying.from) : 0

  const pageProps = (p: number) => ({
    mode,
    printed,
    scale,
    tajweed: prefs.tajweed ? tajweed : null,
    mistakes: mistakeMap,
    showMistakes: prefs.showMistakes || mode !== 'off' || pen,
    mark,
    noted: noteMap,
    wirdEnds: wirdEndsOn(p),
  })

  return (
    <div className={'reader' + (chrome ? ' chrome' : '')}>
      <header className={'reader-bar' + (mode !== 'off' ? ' docked' : '') + (showBar ? '' : ' hidden')}>
        <button className="glass-button" aria-label="رجوع" onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <button className="glass-title" aria-label="فهرس السور" onClick={() => setIndexOpen(true)}>
          <span className="glass-title-name quran-font">{headerSurah.name}</span>
          <span className="reader-meta">
            {review ? 'مراجعة • ' : ''}الجزء {arabicDigits(q.juzOf(first))} • الربع {arabicDigits(q.hizbQuarterOf(first))}
          </span>
          <Icon name="chevronDown" size={16} />
        </button>
        {mode !== 'off' && (
          <button className="glass-button on" aria-label="إيقاف وضع الحفظ" aria-pressed onClick={() => setMode('off')}>
            <Icon name="eye" />
          </button>
        )}
        <button className="glass-button khatma-button" aria-label="الختمة والورد" onClick={() => navigate('wird')}>
          {khatmaDone !== null && (
            <svg className="khatma-ring" viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="16" />
              <circle className="done" cx="18" cy="18" r="16" pathLength="100" strokeDasharray={`${khatmaDone * 100} 100`} />
            </svg>
          )}
          <Icon name="calendar" size={20} />
        </button>
        <button className={'glass-button' + (prefs.tajweed || playerActive ? ' dot' : '')} aria-label="أدوات القراءة" onClick={() => setToolsOpen(true)}>
          <Icon name="tune" />
        </button>
      </header>

      <div
        className={
          'page-view' +
          (pen ? ' pen-mode' : '') +
          (mode !== 'off' ? ' below-bar' : '') +
          (tools ? ' above-tools' : '') +
          (flying ? ' flying' : '') +
          (scrolling ? ' scroll-mode' : '')
        }
        onTouchStart={scrolling ? undefined : swipe.onTouchStart}
        onTouchMove={scrolling ? undefined : swipe.onTouchMove}
        onTouchEnd={scrolling ? undefined : swipe.onTouchEnd}
        onTouchCancel={scrolling ? undefined : swipe.onTouchCancel}
        onClickCapture={(e) => !scrolling && swipe.wasDragged() && e.stopPropagation()}
        onClick={() => (selected !== null ? setSelected(null) : setChrome((c) => !c))}
      >
        {scrolling ? (
          <ScrollColumn
            page={page}
            count={q.pageCount}
            onPage={(p) => {
              setSelected(null)
              goTo(p)
            }}
            render={(p, top, height) => (
              <MushafPage
                key={p}
                page={p}
                offset={0}
                stacked={{ top, height, current: p === page }}
                {...pageProps(p)}
                selected={p === page ? selected : null}
                playing={p === page ? playing : null}
                revealed={p === page ? revealed : NONE}
                marks={p === page ? marks : NONE}
                actions={p === page ? actions : null}
              />
            )}
          />
        ) : (
        <div className="page-track" ref={trackRef}>
          {flying && (
            <>
              {Array.from({ length: flying.sheets }, (_, k) => (
                <GhostPage key={`g${k}`} offset={-dir * (k + 1)} />
              ))}
              <MushafPage
                key={`from${flying.from}`}
                page={flying.from}
                offset={-dir * (flying.sheets + 1)}
                {...pageProps(flying.from)}
                selected={null}
                playing={null}
                revealed={NONE}
                marks={NONE}
                actions={null}
              />
            </>
          )}
          {pages.map((p) => (
            <MushafPage
              key={p}
              page={p}
              offset={p - page}
              {...pageProps(p)}
              roomyFoot={p === page && mini}
              selected={p === page ? selected : null}
              playing={p === page ? playing : null}
              revealed={p === page ? revealed : NONE}
              marks={p === page ? marks : NONE}
              actions={p === page ? actions : null}
            />
          ))}
        </div>
        )}
        {/* Behind the tools the page dims; a tap on it puts them away. */}
        <div
          className={'page-dim' + (chrome && selected === null && !tools ? ' on' : '')}
          onClick={(e) => {
            e.stopPropagation()
            setChrome(false)
          }}
        />
      </div>

      {mini && <MiniPlayer side={page % 2 ? 'left' : 'right'} onExpand={() => setChrome(true)} />}

      {trail && !tools && selected === null && (
        <ReturnThumb
          page={trail.page}
          open={chrome}
          printed={printed}
          onBack={() => jumpTo(trail.page)}
          onDismiss={() => returnTrail.set(null)}
        />
      )}

      {chrome && !tools && selected === null && !scrolling && (
        <FontSlider value={scale} onChange={(v) => readerPrefs.set((p) => ({ ...p, scale: v }))} />
      )}

      {tools && (
        <div className="bottom-stack docked" onClick={(e) => e.stopPropagation()}>
          {reciting && (
            <ReciteBar
              key={page}
              page={page}
              pen={pen}
              marks={marks.size}
              onPen={() => setPen((p) => !p)}
              onRevealAll={() => reveal(pageWords.flatMap((ws, a) => ws.map((_, w) => wordKey(first + a, w))))}
              onToast={showToast}
              onClose={() => {
                setReciting(false)
                setPen(false)
              }}
            />
          )}
          {mode !== 'off' && !reciting && (
            <HifzBar
              mode={mode}
              pen={pen}
              review={review}
              memorized={isMemorized}
              marks={marks.size}
              onMode={setMode}
              onPen={() => setPen((p) => !p)}
              onWord={revealNextWord}
              onAyah={revealNextAyah}
              onHide={() => setRevealed(new Set())}
              onRecite={() => {
                setRevealed(new Set())
                setReciting(true)
              }}
              onMemorized={() => {
                if (isMemorized) {
                  unmarkMemorized(page)
                  showToast('أُزيلت من المحفوظ')
                } else {
                  markMemorized([page])
                  showToast('أُضيفت للمحفوظ، وستظهر في مراجعاتك')
                }
              }}
              onFinish={() => setGrading(true)}
            />
          )}
          {playerActive && <PlayerBar />}
        </div>
      )}

      <div className={'bottom-stack' + (tools ? '' : ' floating')} onClick={(e) => e.stopPropagation()}>
        {selected !== null ? (
          <AyahActions
            index={selected}
            similar={similar?.[selected]?.length ?? 0}
            onClose={() => setSelected(null)}
            onToast={showToast}
            onStudy={(tab) => setStudy({ index: selected, tab })}
            onImage={() => setSharing(selected)}
            onWirdMark={() => {
              setWirdMark(selected, page)
              setSelected(null)
              showToast(plan ? 'وُضعت علامة الورد هنا، وستكمل ختمتك منها' : 'وُضعت علامة الورد هنا')
            }}
          />
        ) : (
          !tools && (
            <div className={'floating-bars' + (chrome ? '' : ' hidden')}>
              {playerActive && <PlayerBar />}
              <nav className="pager">
                <button className="icon-button" aria-label="الصفحة السابقة" onClick={() => goTo(page - 1)} disabled={page <= 1}>
                  <Icon name="chevronRight" />
                </button>
                <span className="pager-mid">
                  <span className="pager-label">
                    صفحة {arabicDigits(page)} من {arabicDigits(q.pageCount)}
                  </span>
                  <span className="position-line" aria-hidden="true">
                    <i style={{ width: `${(page / q.pageCount) * 100}%` }} />
                  </span>
                </span>
                <button className="icon-button" aria-label="الصفحة التالية" onClick={() => goTo(page + 1)} disabled={page >= q.pageCount}>
                  <Icon name="chevronLeft" />
                </button>
              </nav>
            </div>
          )
        )}
      </div>

      {indexOpen && <SurahIndex page={page} onPick={(p) => jumpTo(p)} onClose={() => setIndexOpen(false)} />}
      {toolsOpen && (
        <ReaderTools
          hifz={mode !== 'off'}
          tajweed={prefs.tajweed}
          listening={playerActive}
          onHifz={() => setMode(mode === 'off' ? prefs.lastHifz : 'off')}
          onListen={() => (playerActive ? player.toggle() : player.play(q, selected ?? first))}
          onPlayerSettings={() => setPlayerOpen(true)}
          onTajweed={toggleTajweed}
          onGuide={() => setGuide(true)}
          onClose={() => setToolsOpen(false)}
        />
      )}
      {playerOpen && <PlayerSheet onClose={() => setPlayerOpen(false)} />}
      {study && <AyahStudy index={study.index} tab={study.tab} onClose={() => setStudy(null)} />}
      {sharing !== null && <ShareImage index={sharing} onClose={() => setSharing(null)} />}
      {grading && <GradeSheet page={page} mistakes={marks.size} onClose={() => setGrading(false)} />}
      {guide && <TajweedGuide onClose={() => setGuide(false)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

interface ColumnProps {
  page: number
  count: number
  /** The page in the middle of the screen changed by scrolling. */
  onPage: (page: number) => void
  render: (page: number, top: number, height: number) => ReactNode
}

/**
 * The pages one under the other, scrolled through. Every page keeps the height of the screen, so it is laid out exactly
 * as in page mode; only the pages on or near the screen are drawn.
 */
function ScrollColumn({ page, count, onPage, render }: ColumnProps) {
  // The scrolling element is the page view around the column.
  const column = useRef<HTMLDivElement>(null)
  const view = { get current() { return column.current?.parentElement ?? null } }
  const [height, setHeight] = useState(0)
  const [top, setTop] = useState(0)
  // The page reached by scrolling, so that the scroll position is not set again when the route follows it.
  const scrolled = useRef(page)

  useLayoutEffect(() => {
    const el = view.current
    if (!el) return
    const measure = () => setHeight(el.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Opened on a page, or sent to one (the index, a search, the recitation): scroll to it.
  useLayoutEffect(() => {
    const el = view.current
    if (!el || !height) return
    if (scrolled.current === page && Math.abs(el.scrollTop - (page - 1) * height) < height) return
    scrolled.current = page
    el.scrollTop = (page - 1) * height
    setTop(el.scrollTop)
  }, [page, height])

  useEffect(() => {
    const el = view.current
    if (!el || !height) return
    const onScroll = () => {
      setTop(el.scrollTop)
      const at = Math.min(count, Math.max(1, Math.floor((el.scrollTop + height / 2) / height) + 1))
      if (at !== scrolled.current) {
        scrolled.current = at
        onPage(at)
      }
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  })

  const from = height ? Math.max(1, Math.floor(top / height)) : page
  const to = height ? Math.min(count, Math.ceil((top + height) / height) + 1) : page
  const shown: number[] = []
  for (let p = from; p <= to; p++) shown.push(p)
  return (
    <div className="page-column" ref={column} style={{ height: height * count }}>
      {height > 0 && shown.map((p) => render(p, (p - 1) * height, height))}
    </div>
  )
}

/** A blank sheet flying past on a far jump: ruled edges and faint lines where the text would be. */
function GhostPage({ offset }: { offset: number }) {
  return (
    <section
      className="mushaf-page ghost"
      style={{ transform: `translateX(calc(${-offset} * (100% + var(--page-gap))))` }}
      aria-hidden="true"
    >
      <div className="page-head" />
      <div className="page-body">
        <div className="ghost-lines" />
      </div>
      <div className="page-foot" />
    </section>
  )
}

interface ToolsProps {
  hifz: boolean
  tajweed: boolean
  listening: boolean
  onHifz: () => void
  onListen: () => void
  onPlayerSettings: () => void
  onTajweed: () => void
  onGuide: () => void
  onClose: () => void
}

/** Each tool closes the sheet as it slides away, then does its work. */
const run = (close: () => void, fn: () => void) => () => {
  close()
  setTimeout(fn, CLOSE_MS)
}

/** The reading tools, behind one button in the header. */
function ReaderTools(p: ToolsProps) {
  return (
    <Sheet title="أدوات القراءة" onClose={p.onClose}>
      {(close) => (
      <div className="tools-grid">
        <button className={'tool-tile' + (p.hifz ? ' on' : '')} aria-pressed={p.hifz} onClick={run(close, p.onHifz)}>
          <Icon name="eye" />
          <span>وضع الحفظ</span>
        </button>
        <button className={'tool-tile' + (p.listening ? ' on' : '')} onClick={run(close, p.onListen)}>
          <Icon name="headphones" />
          <span>{p.listening ? 'إيقاف/تشغيل' : 'استماع'}</span>
        </button>
        <button className="tool-tile" onClick={run(close, p.onPlayerSettings)}>
          <Icon name="repeat" />
          <span>التلاوة والتكرار</span>
        </button>
        <button className={'tool-tile' + (p.tajweed ? ' on' : '')} aria-pressed={p.tajweed} onClick={run(close, p.onTajweed)}>
          <Icon name="palette" />
          <span>ألوان التجويد</span>
        </button>
        <button className="tool-tile" onClick={run(close, p.onGuide)}>
          <Icon name="book" />
          <span>دليل الألوان</span>
        </button>
        <button className="tool-tile" onClick={run(close, () => navigate('search'))}>
          <Icon name="search" />
          <span>بحث</span>
        </button>
        <button className="tool-tile" onClick={run(close, () => navigate('downloads'))}>
          <Icon name="download" />
          <span>التحميلات</span>
        </button>
        <button className="tool-tile" onClick={run(close, () => navigate('settings'))}>
          <Icon name="settings" />
          <span>الإعدادات</span>
        </button>
      </div>
      )}
    </Sheet>
  )
}

/** Scrolls to a word or ayah on the rare page that does not fit the screen. */
function show(selector: string, block: ScrollLogicalPosition = 'nearest') {
  document.querySelector(`.mushaf-page.current .overflowing ${selector}`)?.scrollIntoView({ block, inline: 'nearest' })
}

interface HifzBarProps {
  mode: 'hide' | 'first'
  pen: boolean
  review: boolean
  memorized: boolean
  marks: number
  onMode: (m: 'hide' | 'first') => void
  onPen: () => void
  onWord: () => void
  onAyah: () => void
  onHide: () => void
  onRecite: () => void
  onMemorized: () => void
  onFinish: () => void
}

function HifzBar(p: HifzBarProps) {
  return (
    <div className="hifz-bar">
      <div className="hifz-row">
        <div className="chips compact" role="radiogroup" aria-label="طريقة الإخفاء">
          <button role="radio" aria-checked={p.mode === 'hide'} className="chip" onClick={() => p.onMode('hide')}>
            إخفاء
          </button>
          <button role="radio" aria-checked={p.mode === 'first'} className="chip" onClick={() => p.onMode('first')}>
            أوائل الكلمات
          </button>
        </div>
        <button className={'tool' + (p.pen ? ' active danger' : '')} aria-pressed={p.pen} onClick={p.onPen}>
          <Icon name="pen" size={18} />
          <span>{p.pen ? `الأخطاء: ${arabicDigits(p.marks)}` : 'قلم الأخطاء'}</span>
        </button>
        {!p.review && (
          <button className={'tool' + (p.memorized ? ' active' : '')} aria-pressed={p.memorized} onClick={p.onMemorized}>
            <Icon name={p.memorized ? 'check' : 'star'} size={18} />
            <span>{p.memorized ? 'محفوظة' : 'حفظتها'}</span>
          </button>
        )}
      </div>
      {p.pen && <p className="hint">اضغط على أي كلمة أخطأت فيها لتسجيلها، واضغط مرة أخرى للتراجع.</p>}
      <div className="hifz-row actions">
        <button className="tool big" onClick={p.onWord}>اكشف كلمة</button>
        <button className="tool big" onClick={p.onAyah}>اكشف آية</button>
        <button className="tool big" aria-label="إخفاء الكل" onClick={p.onHide}>
          <Icon name="refresh" size={18} />
        </button>
        <button className="tool big" aria-label="سمّع لنفسك" onClick={p.onRecite}>
          <Icon name="mic" size={18} />
        </button>
        {p.review && (
          <button className="tool big primary" onClick={p.onFinish}>
            إنهاء المراجعة
          </button>
        )}
      </div>
    </div>
  )
}

const GRADES: [Grade, string, string][] = [
  [0, 'نسيتها', 'تعود غدًا'],
  [3, 'صعبة', 'تعود قريبًا'],
  [4, 'جيدة', 'تتباعد'],
  [5, 'ممتازة', 'تتباعد أكثر'],
]

function GradeSheet({ page, mistakes: n, onClose }: { page: number; mistakes: number; onClose: () => void }) {
  const q = useQuran()
  const suggested = suggestGrade(n)
  const grade = (g: Grade) => {
    gradePage(page, g)
    const today = dayNumber()
    const due = Object.entries(memorized.get())
      .filter(([p, c]) => Number(p) !== page && c.due <= today)
      .sort((a, b) => a[1].due - b[1].due || Number(a[0]) - Number(b[0]))
    if (due.length) navigate(`read/${due[0][0]}?review=1`, { replace: true })
    else navigate('hifz?done=1', { replace: true })
  }
  return (
    <Sheet title={`كيف كانت مراجعة صفحة ${arabicDigits(page)}؟`} onClose={onClose}>
      <p className="grade-summary">
        {q.surahs[q.surahOf(q.pageRange(page)[0])].name}: {n === 0 ? 'لم تسجّل أي خطأ.' : `عدد الأخطاء المسجّلة: ${count(n, mistakesWord)}.`}
      </p>
      <div className="grades">
        {GRADES.map(([g, label, sub]) => (
          <button key={g} className={'grade g' + g + (g === suggested ? ' suggested' : '')} onClick={() => grade(g)}>
            <strong>{label}</strong>
            <small>{sub}</small>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

interface AyahActionsProps {
  index: number
  similar: number
  onClose: () => void
  onToast: (m: string) => void
  onStudy: (tab: StudyTab) => void
  onImage: () => void
  onWirdMark: () => void
}

function AyahActions({ index, similar, onClose: closeNow, onToast, onStudy, onImage, onWirdMark }: AyahActionsProps) {
  const q = useQuran()
  const [closing, onClose] = useClosing(closeNow)
  const marks = useStore(bookmarks)
  const noteMap = useStore(notes)
  const mark = useStore(wirdMark)
  const marked = marks.some((b) => b.i === index)
  const surah = q.surahs[q.surahOf(index)]
  const ref = `${surah.name} • آية ${arabicDigits(q.ayahNo(index))}`
  const shareText = `${q.text[index]}\n[${surah.name}: ${arabicDigits(q.ayahNo(index))}]`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText)
      onToast('تم نسخ الآية')
    } catch {
      onToast('تعذّر النسخ')
    }
  }
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: shareText })
      } catch {
        // cancelled
      }
    } else {
      await copy()
    }
  }

  return (
    <div className={'sheet' + (closing ? ' closing' : '')}>
      <div className="sheet-head">
        <div className="sheet-title">{ref}</div>
        <button className="icon-button" aria-label="إغلاق" onClick={onClose}>
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="sheet-actions">
        <button
          className="sheet-button"
          onClick={() => {
            player.play(q, index)
            onClose()
          }}
        >
          <Icon name="play" />
          <span>استماع</span>
        </button>
        <button className="sheet-button" onClick={() => onStudy('tafsir')}>
          <Icon name="book" />
          <span>تفسير</span>
        </button>
        <button className={'sheet-button' + (similar ? ' badge-host' : '')} onClick={() => onStudy('similar')}>
          <Icon name="layers" />
          <span>متشابهات</span>
          {similar > 0 && <b className="count">{arabicDigits(similar)}</b>}
        </button>
        <button className={'sheet-button' + (noteMap[index] ? ' active' : '')} onClick={() => onStudy('note')}>
          <Icon name="pen" />
          <span>تدبّر</span>
        </button>
        <button
          className={'sheet-button' + (marked ? ' active' : '')}
          onClick={() => {
            toggleBookmark(index)
            onToast(marked ? 'أُزيلت العلامة' : 'أُضيفت العلامة')
          }}
        >
          <Icon name={marked ? 'bookmarkFilled' : 'bookmark'} />
          <span>{marked ? 'إزالة' : 'علامة'}</span>
        </button>
        <button className={'sheet-button' + (mark?.ayah === index ? ' active' : '')} onClick={onWirdMark}>
          <Icon name="flag" />
          <span>علامة الورد</span>
        </button>
        <button className="sheet-button" onClick={onImage}>
          <Icon name="image" />
          <span>صورة</span>
        </button>
        <button className="sheet-button" onClick={copy}>
          <Icon name="copy" />
          <span>نسخ</span>
        </button>
        <button className="sheet-button" onClick={share}>
          <Icon name="share" />
          <span>مشاركة</span>
        </button>
      </div>
    </div>
  )
}
