import { type RefObject, useLayoutEffect } from 'react'

// A page with little text (Al-Fatiha) should not grow without limit, and below the minimum nobody can read it: only
// then does the page fall back to scrolling (e.g. a phone held sideways).
const MAX_SIZE = 42
const MIN_SIZE = 13
const MIN_LEADING = 1.8
const MAX_LEADING = 2.3

/** Largest value in [lo, hi] (to within `step`) for which `ok` holds, or null when not even `lo` does. */
export function largest(lo: number, hi: number, step: number, ok: (v: number) => boolean): number | null {
  if (ok(hi)) return hi
  if (!ok(lo)) return null
  while (hi - lo > step) {
    const mid = (lo + hi) / 2
    if (ok(mid)) lo = mid
    else hi = mid
  }
  return lo
}

/**
 * Show the whole mushaf page at once: choose the largest font with which `page` fits in `box`, then spread the lines
 * over the height that is left. `deps` are the things that change the length of the page's text or controls.
 */
export function useFitPage(box: RefObject<HTMLElement | null>, page: RefObject<HTMLElement | null>, deps: unknown[]) {
  useLayoutEffect(() => {
    const outer = box.current
    const inner = page.current
    if (!outer || !inner) return

    const fit = () => {
      const style = getComputedStyle(outer)
      const room = outer.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      if (room <= 0) return
      const set = (size: number, leading: number) => {
        inner.style.setProperty('--quran-size', `${size}px`)
        inner.style.setProperty('--leading', String(leading))
      }
      const fits = (size: number, leading: number) => {
        set(size, leading)
        return inner.offsetHeight <= room
      }
      const size = largest(MIN_SIZE, MAX_SIZE, 0.1, (s) => fits(s, MIN_LEADING))
      outer.classList.toggle('overflowing', size === null)
      if (size === null) set(MIN_SIZE + 3, MIN_LEADING)
      else set(size, largest(MIN_LEADING, MAX_LEADING, 0.005, (l) => fits(size, l)) ?? MIN_LEADING)
    }

    fit()
    let live = true
    // The first page can be laid out before the Quran font is ready.
    void document.fonts?.ready.then(() => live && fit())
    const observer = new ResizeObserver(fit)
    observer.observe(outer)
    return () => {
      live = false
      observer.disconnect()
    }
  }, deps)
}
