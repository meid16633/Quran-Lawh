import { type RefObject, useLayoutEffect } from 'react'

// A page with little text (Al-Fatiha) should not grow without limit, and below the minimum nobody can read it: only
// then does the page fall back to scrolling (e.g. a phone held sideways).
const MAX_SIZE = 42
const MIN_SIZE = 13
const MIN_LEADING = 1.8
const MAX_LEADING = 2.3

/**
 * Largest value in [lo, hi] (to within `step`) for which `ok` holds, or null when not even `lo` does. Every check
 * lays out a page, so the search starts around `guess` and widens from there.
 */
export function largest(lo: number, hi: number, step: number, ok: (v: number) => boolean, guess = (lo + hi) / 2): number | null {
  const [min, max] = [lo, hi]
  let found = false
  let reach = Math.max(guess * 0.03, step)
  let at = Math.min(Math.max(guess, lo), hi)
  // Close in on the boundary from the guess...
  if (ok(at)) {
    found = true
    lo = at
    while (lo < max) {
      at = Math.min(lo + reach, max)
      if (!ok(at)) {
        hi = at
        break
      }
      lo = at
      reach *= 2
    }
    if (lo === max) return max
  } else {
    hi = at
    while (!found) {
      if (hi === min) return null
      at = Math.max(hi - reach, min)
      if (ok(at)) {
        found = true
        lo = at
      } else hi = at
      reach *= 2
    }
  }
  // ...then halve the interval.
  while (hi - lo > step) {
    const mid = (lo + hi) / 2
    if (ok(mid)) lo = mid
    else hi = mid
  }
  return lo
}

interface Fit {
  size: number
  leading: number
  overflows: boolean
}

const cache = new Map<string, Fit>()

function measure(page: HTMLElement, room: number): Fit {
  const height = (size: number, leading: number) => {
    apply(page, { size, leading, overflows: false })
    return page.offsetHeight
  }
  // The text's area grows with the square of the font size, which gives a close first guess.
  const guess = 26 * Math.sqrt(room / Math.max(1, height(26, MIN_LEADING)))
  const size = largest(MIN_SIZE, MAX_SIZE, 0.15, (s) => height(s, MIN_LEADING) <= room, guess)
  if (size === null) return { size: MIN_SIZE + 3, leading: MIN_LEADING, overflows: true }
  // Spread the lines over the height that is left; the line breaks stay, so the height is linear in the leading.
  const low = height(size, MIN_LEADING)
  const high = height(size, MAX_LEADING)
  let leading = MAX_LEADING
  if (high > room) leading = MIN_LEADING + ((MAX_LEADING - MIN_LEADING) * (room - low)) / (high - low)
  while (leading > MIN_LEADING && height(size, leading) > room) leading = Math.max(MIN_LEADING, leading - 0.005)
  return { size, leading, overflows: false }
}

function apply(page: HTMLElement, { size, leading }: Fit) {
  page.style.setProperty('--quran-size', `${size}px`)
  page.style.setProperty('--leading', String(leading))
}

/**
 * Show a whole mushaf page at once: the largest font with which `page` fits in `box`. `content` names what is on the
 * page (anything that changes its length), so a page that was measured before is shown at once.
 */
export function useFitPage(
  box: RefObject<HTMLElement | null>,
  page: RefObject<HTMLElement | null>,
  content: string,
  active = true,
) {
  useLayoutEffect(() => {
    const outer = box.current
    const inner = page.current
    if (!active || !outer || !inner) return

    const fit = () => {
      const room = outer.clientHeight
      if (room <= 0 || outer.clientWidth <= 0) return
      const key = `${content}|${outer.clientWidth}x${room}`
      const known = cache.get(key)
      const result = known ?? measure(inner, room)
      apply(inner, result)
      outer.classList.toggle('overflowing', result.overflows)
      // Measured with a fallback font, the result is only good until the Quran font is ready.
      if (!known && fontReady()) cache.set(key, result)
    }

    fit()
    let live = true
    if (!fontReady()) void document.fonts?.ready.then(() => live && fit())
    const observer = new ResizeObserver(fit)
    observer.observe(outer)
    return () => {
      live = false
      observer.disconnect()
      inner.style.removeProperty('--quran-size')
      outer.classList.remove('overflowing')
    }
  }, [content, active])
}

function fontReady(): boolean {
  return !document.fonts || document.fonts.status === 'loaded' && document.fonts.check("20px Hafs")
}

// ---- printed lines ----

/** Width of a full line, in font sizes: the smaller, the larger the letters. Most lines are 14 to 18 wide by nature. */
const LINE_EM = 17
/** How far words may close up, and the gap above which letters are widened a little too (in font sizes). */
const TIGHT = -0.1
const LOOSE = 0.25
const NARROWEST = 0.9
const WIDEST = 1.07

export interface LineFit {
  /** Extra space between words, in font sizes. */
  spacing: number
  /** Horizontal scale of the letters. */
  scale: number
}

/** Width of this page's lines in font sizes: wider (so a smaller font) only when a crowded line would not fit. */
export function lineWidth(lines: { width: number; gaps: number }[]): number {
  return Math.max(LINE_EM, ...lines.map((l) => (l.width + TIGHT * l.gaps) * NARROWEST))
}

/** Fills a line of natural `width` with `gaps` between words to `target` (all in font sizes). */
export function fitLine(width: number, gaps: number, target: number): LineFit {
  if (!gaps) return { spacing: 0, scale: Math.min(WIDEST, target / width) }
  let scale = 1
  const spacing = (target - width) / gaps
  if (spacing < TIGHT) scale = target / (width + TIGHT * gaps)
  else if (spacing > LOOSE) scale = Math.min(WIDEST, 1 + (target / (width + LOOSE * gaps) - 1) * 0.6)
  return { spacing: (target / scale - width) / gaps, scale }
}

const lineCache = new Map<string, { size: number; height: number | null; width: number; lines: (LineFit | null)[] }>()
const REFERENCE = 40
/** Al-Fatiha and the first page of al-Baqarah: the surah's frame and seven lines. */
const OPENING_ROWS = 8

/**
 * Sets a page with the lines of the printed mushaf: one font size for the page, every line filled to the same width.
 * Lines are the `.mline-text` elements; those with data-middle keep their natural width.
 */
export function useFitLines(
  body: RefObject<HTMLElement | null>,
  page: RefObject<HTMLElement | null>,
  content: string,
  active: boolean,
) {
  useLayoutEffect(() => {
    const outer = body.current
    const el = page.current
    if (!active || !outer || !el) return
    const fit = () => {
      const box = el.querySelector<HTMLElement>('.mlines')
      if (!box) return
      // The room there is, before any height set below.
      el.style.height = box.style.height = ''
      if (box.clientWidth <= 0 || box.clientHeight <= 0) return
      const texts = [...box.querySelectorAll<HTMLElement>('.mline-text')]
      const rows = box.childElementCount
      const key = `${content}|${box.clientWidth}x${box.clientHeight}`
      let result = lineCache.get(key)
      if (!result) {
        box.style.setProperty('--quran-size', `${REFERENCE}px`)
        for (const t of texts) {
          t.style.wordSpacing = '0px'
          t.style.transform = 'none'
        }
        const measured = texts.map((t) => ({
          width: t.getBoundingClientRect().width / REFERENCE,
          gaps: (t.textContent!.match(/[ \u00A0]/g) ?? []).length,
          middle: 'middle' in t.dataset,
        }))
        // The opening pages have short centred lines, set larger as in print.
        const em = rows === OPENING_ROWS ? Math.max(...measured.map((l) => l.width)) + 1.5 : lineWidth(measured)
        const byWidth = box.clientWidth / em
        const byHeight = box.clientHeight / rows / (rows === OPENING_ROWS ? 1.9 : 1.7)
        // Where the lines would be too small to read (a phone held sideways), the page scrolls instead.
        const overflows = byHeight < MIN_SIZE
        const size = overflows ? Math.min(byWidth, MAX_SIZE) : Math.min(byWidth, byHeight)
        result = {
          size,
          height: overflows ? size * rows * 1.9 : null,
          width: size * em,
          lines: measured.map((l) => (l.middle ? null : fitLine(l.width, l.gaps, em))),
        }
        if (fontReady()) lineCache.set(key, result)
      }
      const { size, height, lines } = result
      outer.classList.toggle('overflowing', height !== null)
      if (height !== null) {
        el.style.height = 'auto'
        box.style.height = `${height}px`
      }
      box.style.setProperty('--quran-size', `${size}px`)
      box.style.setProperty('--line-width', `${result.width}px`)
      texts.forEach((t, k) => {
        const l = lines[k]
        t.style.wordSpacing = `${(l?.spacing ?? 0.08) * size}px`
        t.style.transform = l && Math.abs(l.scale - 1) > 0.002 ? `scaleX(${l.scale})` : 'none'
      })
    }
    fit()
    let live = true
    if (!fontReady()) void document.fonts?.ready.then(() => live && fit())
    const observer = new ResizeObserver(fit)
    observer.observe(outer)
    return () => {
      live = false
      observer.disconnect()
      el.style.height = ''
      outer.classList.remove('overflowing')
    }
  }, [content, active])
}
