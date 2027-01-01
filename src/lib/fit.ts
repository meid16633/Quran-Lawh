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
export function useFitPage(box: RefObject<HTMLElement | null>, page: RefObject<HTMLElement | null>, content: string) {
  useLayoutEffect(() => {
    const outer = box.current
    const inner = page.current
    if (!outer || !inner) return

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
    }
  }, [content])
}

function fontReady(): boolean {
  return !document.fonts || document.fonts.status === 'loaded' && document.fonts.check("20px Hafs")
}
