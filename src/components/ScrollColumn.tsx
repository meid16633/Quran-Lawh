import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'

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
export function ScrollColumn({ page, count, onPage, render }: ColumnProps) {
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
