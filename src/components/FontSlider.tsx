import { useRef, useState } from 'react'
import { arabicDigits } from '../lib/quran'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

export const MIN_SCALE = 1
export const MAX_SCALE = 2

/** A value dragged along the slider, to the nearest tenth: the top is the largest text. */
export function scaleAt(fromTop: number, height: number): number {
  const t = 1 - Math.min(1, Math.max(0, fromTop / height))
  return Math.round((MIN_SCALE + t * (MAX_SCALE - MIN_SCALE)) * 10) / 10
}

/**
 * The slider on the side of the page that makes the Quran text larger by a ratio. At the bottom (100%) the page is
 * the printed page as always, whole on the screen; above it the text flows larger and the page scrolls.
 */
export function FontSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const track = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const set = (clientY: number) => {
    const box = track.current!.getBoundingClientRect()
    const v = scaleAt(clientY - box.top, box.height)
    if (v !== value) onChange(v)
  }
  const at = (value - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)
  const label = t('{0}٪', arabicDigits(Math.round(value * 100)))
  return (
    <div className={'font-slider' + (dragging ? ' dragging' : '')} onClick={(e) => e.stopPropagation()}>
      <span className="font-slider-big" aria-hidden="true">
        <Icon name="textSize" size={18} />
      </span>
      <div
        ref={track}
        className="font-slider-track"
        role="slider"
        aria-label={t('حجم خط المصحف')}
        aria-orientation="vertical"
        aria-valuemin={MIN_SCALE * 100}
        aria-valuemax={MAX_SCALE * 100}
        aria-valuenow={Math.round(value * 100)}
        aria-valuetext={label}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(true)
          set(e.clientY)
        }}
        onPointerMove={(e) => dragging && set(e.clientY)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') onChange(Math.min(MAX_SCALE, Math.round((value + 0.1) * 10) / 10))
          if (e.key === 'ArrowDown') onChange(Math.max(MIN_SCALE, Math.round((value - 0.1) * 10) / 10))
        }}
      >
        <span className="font-slider-fill" style={{ height: `${at * 100}%` }} />
        <span className="font-slider-thumb" style={{ bottom: `${at * 100}%` }} />
      </div>
      <button className="font-slider-value" onClick={() => onChange(MIN_SCALE)} aria-label={t('الحجم العادي')}>
        {value === MIN_SCALE ? t('عادي') : label}
      </button>
    </div>
  )
}
