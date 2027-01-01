import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import type { Dhikr, When } from '../data/adhkar'
import { adhkarState, cleared, counted, countsToday, doneToday, listFor, whenNow } from '../lib/adhkar'
import { count, type Forms } from '../lib/arabic'
import { useQuran } from '../lib/context'
import { arabicDigits } from '../lib/quran'
import { back } from '../lib/router'
import { useStore } from '../lib/store'
import { verseOnly } from '../lib/words'

const timesWord: Forms = { one: 'مرة واحدة', two: 'مرتان', few: 'مرات', many: 'مرة' }

export function Adhkar() {
  const [when, setWhen] = useState<When>(whenNow)
  const state = useStore(adhkarState)
  const list = listFor(when)
  const counts = countsToday(state, when)
  const done = doneToday(state, when)
  const cards = useRef(new Map<string, HTMLElement>())

  // Opened from a screen that was scrolled down, it still begins at the top.
  useLayoutEffect(() => window.scrollTo(0, 0), [])

  const tap = (d: Dhikr, k: number) => {
    const n = (counts[d.id] ?? 0) + 1
    if (n > d.times) return
    adhkarState.set((s) => counted(s, when, d.id, n))
    if (n < d.times) return
    navigator.vibrate?.(30)
    // On to the next one that is left.
    const next = list.slice(k + 1).find((x) => (counts[x.id] ?? 0) < x.times)
    if (next) cards.current.get(next.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label="رجوع" onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">أذكار الصباح والمساء</h1>
      </header>
      <main className="content">
        <div className="tabs" role="tablist">
          {(
            [
              ['morning', 'الصباح'],
              ['evening', 'المساء'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={when === id}
              className="tab"
              onClick={() => {
                setWhen(id)
                window.scrollTo(0, 0)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="adhkar-progress">
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${(done / list.length) * 100}%` }} />
          </span>
          <span className="muted">
            {done === list.length ? 'أتممتها، تقبل الله' : `${arabicDigits(done)} من ${arabicDigits(list.length)}`}
          </span>
          {Object.keys(counts).length > 0 && (
            <button className="text-button" onClick={() => adhkarState.set((s) => cleared(s, when))}>
              ابدأ من جديد
            </button>
          )}
        </div>
        {list.map((d, k) => {
          const n = counts[d.id] ?? 0
          const finished = n >= d.times
          return (
            <section
              key={`${when}-${d.id}`}
              className={'card dhikr' + (finished ? ' done' : '')}
              ref={(el) => {
                if (el) cards.current.set(d.id, el)
                else cards.current.delete(d.id)
              }}
            >
              {d.title && <span className="dhikr-head">{d.title}</span>}
              {d.verses ? <Verses of={d.verses} /> : <p className="dhikr-text plain">{d.text}</p>}
              <div className="dhikr-foot">
                <span className="muted">{d.source}</span>
                <button className="dhikr-count" disabled={finished} onClick={() => tap(d, k)}>
                  {finished ? (
                    <>
                      <Icon name="check" /> تم
                    </>
                  ) : d.times === 1 ? (
                    'قرأته'
                  ) : n === 0 ? (
                    count(d.times, timesWord)
                  ) : (
                    <>
                      {arabicDigits(n)} <small>من {arabicDigits(d.times)}</small>
                    </>
                  )}
                </button>
              </div>
            </section>
          )
        })}
        <p className="muted center">
          الأذكار من «حصن المسلم»، وروجعت ألفاظها كلمة كلمة على كتب الحديث المذكورة تحت كل ذكر. والآيات من نص المصحف نفسه.
        </p>
      </main>
    </div>
  )
}

/** The verses from the mushaf; a whole surah opens with the basmala. */
function Verses({ of: [surah, from, to] }: { of: [number, number, number] }) {
  const q = useQuran()
  const start = q.surahStarts[surah - 1]
  return (
    <>
      {from === 1 && <p className="dhikr-text basmala-line">{verseOnly(q.text[0])}</p>}
      <p className="dhikr-text">
        {Array.from({ length: to - from + 1 }, (_, k) => `${verseOnly(q.text[start + from - 1 + k])}\u00A0${arabicDigits(from + k)}`).join(' ')}
      </p>
    </>
  )
}
