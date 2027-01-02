import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react'
import { DhikrCard } from '../components/DhikrCard'
import { Icon, type IconName } from '../components/Icon'
import type { Dhikr, When } from '../data/adhkar'
import { DUA_CATEGORIES, categoryById, type DuaCategory } from '../data/duas'
import { adhkarState, cleared, counted, countsToday, doneToday, listFor, whenNow } from '../lib/adhkar'
import {
  clearedCounts,
  countedOnce,
  countsNow,
  doneOf,
  duaCounts,
  favourites,
  findByKey,
  periodOf,
  searchAdhkar,
} from '../lib/duas'
import { arabicDigits } from '../lib/quran'
import { back, navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { prayerPeriod, usePrayerTimes } from '../lib/useNow'
import { t } from '../lib/i18n'

// Opened from a screen that was scrolled down, it still begins at the top.
// (Without braces: newer browsers return a promise from scrollTo, which React would take for a clean-up.)
const useTop = () =>
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])

function Header({ title }: { title: string }) {
  return (
    <header className="topbar">
      <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
        <Icon name="chevronRight" />
      </button>
      <h1 className="topbar-title">{title}</h1>
    </header>
  )
}

const ICONS: Record<string, IconName> = {
  morning: 'sun',
  evening: 'moon',
  sleep: 'bed',
  salah: 'mosque',
  mawaqif: 'hands',
  awrad: 'beads',
}

/** All adhkar: the categories, a search through their words, and the starred ones. */
export function AdhkarHub() {
  useTop()
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const found = searchAdhkar(deferred)
  const favs = useStore(favourites)
  const state = useStore(adhkarState)
  const counts = useStore(duaCounts)
  const { times } = usePrayerTimes()
  const now = whenNow()

  const progress = (c: DuaCategory) => {
    if (!c.counted) return null
    const items = c.sections.flatMap((s) => s.items)
    const done = doneOf(items, countsNow(counts, c.id, periodOf(c.id, new Date(), prayerPeriod(times))))
    return done === items.length ? t('أتممتها ✓') : done ? t('{0} من {1}', arabicDigits(done), arabicDigits(items.length)) : null
  }
  const day = (when: When) => {
    const total = listFor(when).length
    const done = doneToday(state, when)
    return done === total ? t('أتممتها ✓') : done ? t('{0} من {1}', arabicDigits(done), arabicDigits(total)) : null
  }

  const rows: { id: string; title: string; sub: string; status: string | null }[] = [
    { id: 'morning', title: t('أذكار الصباح'), sub: t('من الفجر إلى العصر'), status: day('morning') },
    { id: 'evening', title: t('أذكار المساء'), sub: t('من العصر إلى الليل'), status: day('evening') },
    ...DUA_CATEGORIES.map((c) => ({ id: c.id, title: c.title, sub: c.sub, status: progress(c) })),
  ]

  return (
    <div className="screen">
      <Header title={t('الأذكار والأدعية')} />
      <main className="content">
        <input
          className="input"
          type="search"
          placeholder={t('ابحث في الأذكار والأدعية')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('بحث في الأذكار')}
        />
        {deferred.trim().length >= 2 ? (
          <>
            <p className="result-count">{found.length ? t('{0} نتيجة', arabicDigits(found.length)) : t('لا توجد نتائج')}</p>
            {found.map((f) => (
              <DhikrCard key={f.key} dhikr={f.dhikr} favKey={f.key} place={f.place} />
            ))}
          </>
        ) : (
          <>
            <ul className="list adhkar-cats">
              {rows.map((r) => (
                <li key={r.id}>
                  <button className={'row' + (r.id === now ? ' now' : '')} onClick={() => navigate(`adhkar/${r.id}`)}>
                    <span className="cat-icon">
                      <Icon name={ICONS[r.id]} />
                    </span>
                    <span className="row-main">
                      <span className="row-title">{r.title}</span>
                      <span className="row-sub">{r.status ?? r.sub}</span>
                    </span>
                    <Icon name="chevronLeft" size={18} />
                  </button>
                </li>
              ))}
            </ul>
            <h2 className="section-title">
              <Icon name="star" size={18} /> {t('المفضلة')}</h2>
            {favs.length === 0 ? (
              <p className="empty">{t('اضغط النجمة تحت أي ذكر ليظهر هنا.')}</p>
            ) : (
              favs.map((key) => {
                const f = findByKey(key)
                return f && <DhikrCard key={key} dhikr={f.dhikr} favKey={key} place={f.place} />
              })
            )}
          </>
        )}
        <p className="muted center">
          {t('الأذكار من «حصن المسلم»، وروجعت ألفاظها كلمة كلمة على كتب الحديث المذكورة تحت كل ذكر. والآيات من نص المصحف نفسه.')}</p>
      </main>
    </div>
  )
}

/** Morning and evening adhkar, each with a counter, starting over every day. */
export function Adhkar({ initial }: { initial?: When }) {
  const [when, setWhen] = useState<When>(() => initial ?? whenNow())
  const state = useStore(adhkarState)
  const list = listFor(when)
  const counts = countsToday(state, when)
  const done = doneToday(state, when)
  const cards = useRef(new Map<string, HTMLElement>())
  useTop()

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
      <Header title={t('أذكار الصباح والمساء')} />
      <main className="content">
        <div className="tabs" role="tablist">
          {(
            [
              ['morning', t('الصباح')],
              ['evening', t('المساء')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={when === id}
              className="tab"
              onClick={() => {
                setWhen(id)
                navigate(`adhkar/${id}`, { replace: true })
                window.scrollTo(0, 0)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <Progress
          done={done}
          total={list.length}
          onClear={Object.keys(counts).length > 0 ? () => adhkarState.set((s) => cleared(s, when)) : null}
        />
        {list.map((d, k) => (
          <DhikrCard
            key={`${when}-${d.id}`}
            dhikr={d}
            favKey={`${when}/${d.id}`}
            n={counts[d.id] ?? 0}
            onTap={() => tap(d, k)}
            cardRef={(el) => {
              if (el) cards.current.set(d.id, el)
              else cards.current.delete(d.id)
            }}
          />
        ))}
        <p className="muted center">
          {t('الأذكار من «حصن المسلم»، وروجعت ألفاظها كلمة كلمة على كتب الحديث المذكورة تحت كل ذكر. والآيات من نص المصحف نفسه.')}</p>
      </main>
    </div>
  )
}

function Progress({ done, total, onClear }: { done: number; total: number; onClear: (() => void) | null }) {
  return (
    <div className="adhkar-progress">
      <span className="bar-track">
        <span className="bar-fill" style={{ width: `${(done / total) * 100}%` }} />
      </span>
      <span className="muted">
        {done === total ? t('أتممتها، تقبل الله') : t('{0} من {1}', arabicDigits(done), arabicDigits(total))}
      </span>
      {onClear && (
        <button className="text-button" onClick={onClear}>
          {t('ابدأ من جديد')}</button>
      )}
    </div>
  )
}

/** Sleep, after the prayer, duas for occasions, and the awrad. */
export function DuaList({ id }: { id: string }) {
  const category = categoryById(id)
  const all = useStore(duaCounts)
  const { times } = usePrayerTimes()
  const cards = useRef(new Map<string, HTMLElement>())
  useTop()
  if (!category) return <AdhkarHub />

  const period = periodOf(category.id, new Date(), prayerPeriod(times))
  const counts = countsNow(all, category.id, period)
  const items = category.sections.flatMap((s) => s.items)
  const done = doneOf(items, counts)

  const tap = (d: Dhikr) => {
    const n = (counts[d.id] ?? 0) + 1
    if (d.times > 0 && n > d.times) return
    duaCounts.set((c) => countedOnce(c, category.id, period, d.id, n))
    if (d.times === 0 || n < d.times) return
    navigator.vibrate?.(30)
    const k = items.indexOf(d)
    const next = items.slice(k + 1).find((x) => x.times > 0 && (counts[x.id] ?? 0) < x.times)
    if (next) cards.current.get(next.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="screen">
      <Header title={category.title} />
      <main className="content">
        {category.id === 'salah' && (
          <p className="muted">{times ? t('يبدأ العدّ من جديد مع كل صلاة.') : t('اضغط «ابدأ من جديد» بعد كل صلاة.')}</p>
        )}
        {category.counted && (
          <Progress
            done={done}
            total={items.length}
            onClear={
              Object.keys(counts).length > 0 ? () => duaCounts.set((c) => clearedCounts(c, category.id, period)) : null
            }
          />
        )}
        {category.sections.length > 1 && (
          <div className="chips section-jump">
            {category.sections.map((s) => (
              <button
                key={s.id}
                className="chip"
                onClick={() =>
                  document.getElementById(`sec-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                {s.title}
              </button>
            ))}
          </div>
        )}
        {category.sections.map((s) => (
          <div key={s.id} className="dua-section" id={`sec-${s.id}`}>
            {s.title && <h2 className="section-title">{s.title}</h2>}
            {s.items.map((d) => {
              const key = s.id === 'all' ? `${category.id}/${d.id}` : `${category.id}/${s.id}/${d.id}`
              return (
                <DhikrCard
                  key={key}
                  dhikr={d}
                  favKey={key}
                  n={category.counted ? (counts[d.id] ?? 0) : undefined}
                  onTap={category.counted ? () => tap(d) : undefined}
                  cardRef={(el) => {
                    if (el) cards.current.set(d.id, el)
                    else cards.current.delete(d.id)
                  }}
                />
              )
            })}
          </div>
        ))}
        <p className="muted center">
          {t('من «حصن المسلم»، وروجعت ألفاظها كلمة كلمة على كتب الحديث المذكورة تحت كل ذكر. والآيات من نص المصحف نفسه.')}</p>
      </main>
    </div>
  )
}
