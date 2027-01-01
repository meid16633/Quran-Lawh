import { type RefObject, useLayoutEffect, useRef } from 'react'

const SETTLE = 'transform 320ms cubic-bezier(0.22, 0.8, 0.3, 1)'
/** A far jump: the pages in between fly past, quickly, whatever the distance. */
const flight = (sheets: number) => `transform ${420 + sheets * 110}ms cubic-bezier(0.5, 0, 0.2, 1)`

/**
 * Which page a released drag goes to: 1 next, -1 previous, 0 back to rest. Distances are positive to the right, which
 * in an Arabic mushaf is towards the next page. `finger` is how far the finger moved and `offset` how far the page is
 * from rest: they differ when the finger caught a page that was still sliding. `speed` is in px/ms.
 */
export function turnOf(finger: number, offset: number, speed: number, width: number): -1 | 0 | 1 {
  if (Math.abs(speed) > 0.3) {
    // A flick goes its own way, unless it only throws back a page that was being dragged.
    return Math.sign(speed) === Math.sign(finger) && Math.abs(finger) > 12 ? (speed > 0 ? 1 : -1) : 0
  }
  return Math.abs(offset) < width * 0.3 ? 0 : offset > 0 ? 1 : -1
}

interface Options {
  page: number
  pageCount: number
  onTurn: (page: number) => void
  /** A horizontal drag begins: the neighbouring pages must be there. */
  onDrag: () => void
}

/**
 * Pages that follow the finger. `track` holds the pages side by side, positioned relative to the current one; its
 * own transform is how far they are from rest. When the page changes, the track is moved by one page in the same
 * frame, so nothing jumps, and then slides to rest. The slide can be caught by the next swipe at any moment.
 */
export function usePageSwipe(track: RefObject<HTMLElement | null>, { page, pageCount, onTurn, onDrag }: Options) {
  const drag = useRef<{ start: number; x: number; y: number; from: number; moving: boolean; samples: [number, number][] } | null>(null)
  const dragged = useRef(false)
  const last = useRef(page)

  const width = () => {
    const el = track.current!
    return el.clientWidth + parseFloat(getComputedStyle(el).getPropertyValue('--page-gap'))
  }
  const position = () => {
    const t = getComputedStyle(track.current!).transform
    return t === 'none' ? 0 : new DOMMatrix(t).m41
  }
  const place = (x: number, animate: boolean | string = false) => {
    const el = track.current!
    el.style.transition = animate === true ? SETTLE : animate || 'none'
    el.style.transform = x === 0 && !animate ? '' : `translate3d(${x}px, 0, 0)`
  }
  // Sheets to fly past on the next change of page, when it is a far jump (see flyTo).
  const sheets = useRef(0)

  useLayoutEffect(() => {
    const step = page - last.current
    last.current = page
    const flying = sheets.current
    sheets.current = 0
    if (!step || !track.current) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return place(0)
    if (Math.abs(step) !== 1) {
      if (!flying) return place(0)
      // The page left behind waits beyond the sheets (the reader draws them), and everything slides in from there.
      place(-Math.sign(step) * (flying + 1) * width())
      void track.current.offsetWidth
      return place(0, flight(flying))
    }
    place(position() - step * width())
    void track.current.offsetWidth // start the slide from here
    place(0, true)
  }, [page])

  return {
    /** The next change of page is a far jump with this many sheets flying past. */
    flyTo(count: number) {
      sheets.current = count
    },
    /** True right after a drag, so that lifting the finger is not taken for a tap. */
    wasDragged: () => dragged.current,
    onTouchStart(e: React.TouchEvent) {
      dragged.current = false
      if (e.touches.length > 1) {
        if (drag.current?.moving) place(0, true)
        drag.current = null
        return
      }
      const t = e.touches[0]
      drag.current = { start: t.clientX, x: t.clientX, y: t.clientY, from: 0, moving: false, samples: [] }
    },
    onTouchMove(e: React.TouchEvent) {
      const d = drag.current
      if (!d) return
      const t = e.touches[0]
      if (!d.moving) {
        const dx = t.clientX - d.x
        const dy = t.clientY - d.y
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        if (Math.abs(dy) > Math.abs(dx)) {
          drag.current = null
          return
        }
        d.moving = true
        dragged.current = true
        d.from = position()
        d.x = t.clientX
        onDrag()
      }
      let x = d.from + t.clientX - d.x
      // Nothing beyond the first and last pages: the page gives a little and comes back.
      if ((x > 0 && page >= pageCount) || (x < 0 && page <= 1)) x /= 3
      place(x)
      d.samples = [...d.samples.filter(([at]) => e.timeStamp - at < 100), [e.timeStamp, t.clientX]]
    },
    onTouchEnd(e: React.TouchEvent) {
      const d = drag.current
      drag.current = null
      if (!d?.moving) return
      const x = e.changedTouches[0].clientX
      const [at, from] = d.samples[0] ?? [e.timeStamp, x]
      const speed = e.timeStamp - at > 0 ? (x - from) / (e.timeStamp - at) : 0
      const turn = turnOf(x - d.start, position(), speed, width())
      const to = page + turn
      if (turn === 0 || to < 1 || to > pageCount) place(0, true)
      else onTurn(to)
    },
    onTouchCancel() {
      if (drag.current?.moving) place(0, true)
      drag.current = null
    },
  }
}
