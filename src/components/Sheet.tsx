import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

/** How long a sheet takes to slide away; keep in step with .closing in styles.css. */
export const CLOSE_MS = 220

/**
 * Closing that waits for the sheet to slide away first: `closing` is true while it goes, then `onClose` runs. Without
 * motion (reduced-motion setting) it closes at once.
 */
export function useClosing(onClose: () => void): [boolean, () => void] {
  const [closing, setClosing] = useState(false)
  const latest = useRef(onClose)
  latest.current = onClose
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const close = useCallback(() => {
    if (timer.current) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return latest.current()
    setClosing(true)
    timer.current = setTimeout(() => latest.current(), CLOSE_MS)
  }, [])
  return [closing, close]
}

/** Lets a sheet be pulled down by its head to close it. */
export function useDragDown(sheet: React.RefObject<HTMLElement | null>, onClose: () => void) {
  const start = useRef<{ y: number; at: number } | null>(null)
  const place = (y: number, animate: boolean) => {
    const el = sheet.current
    if (!el) return
    el.style.transition = animate ? 'transform 0.2s ease-out' : 'none'
    el.style.transform = y ? `translateY(${y}px)` : ''
  }
  return {
    onTouchStart(e: React.TouchEvent) {
      start.current = { y: e.touches[0].clientY, at: e.timeStamp }
    },
    onTouchMove(e: React.TouchEvent) {
      if (!start.current) return
      place(Math.max(0, e.touches[0].clientY - start.current.y), false)
    },
    onTouchEnd(e: React.TouchEvent) {
      const s = start.current
      start.current = null
      if (!s) return
      const dy = e.changedTouches[0].clientY - s.y
      const speed = dy / Math.max(1, e.timeStamp - s.at)
      if (dy > 110 || (dy > 30 && speed > 0.5)) {
        const el = sheet.current
        if (el) el.style.transition = ''
        onClose()
      } else place(0, true)
    },
  }
}

/** A modal bottom sheet with a backdrop. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  /** The content, or a function of the closing that lets a choice in it close the sheet smoothly. */
  children: ReactNode | ((close: () => void) => ReactNode)
}) {
  const [closing, close] = useClosing(onClose)
  const ref = useRef<HTMLDivElement>(null)
  const drag = useDragDown(ref, close)
  return (
    <div className={'backdrop' + (closing ? ' closing' : '')} onClick={close}>
      <div ref={ref} className="modal-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head" {...drag}>
          <span className="grabber" aria-hidden="true" />
          <h2>{title}</h2>
          <button className="icon-button" aria-label={t('إغلاق')} onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{typeof children === 'function' ? children(close) : children}</div>
      </div>
    </div>
  )
}

/** A row of mutually exclusive choices. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className="chips" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={String(v)} role="radio" aria-checked={v === value} className="chip" onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
