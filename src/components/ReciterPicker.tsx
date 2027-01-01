import { useState } from 'react'
import { arabicDigits } from '../lib/quran'
import { GROUPS, RECITERS, type ReciterGroup, favoriteReciters, toggleFavorite } from '../lib/reciters'
import { useStore } from '../lib/store'
import { Icon } from './Icon'

type Filter = 'favorites' | 'all' | ReciterGroup

/** The reciters by kind of recitation, with a star to keep favourites first. */
export function ReciterPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const favorites = useStore(favoriteReciters)
  const [filter, setFilter] = useState<Filter>(() =>
    favorites.length ? 'favorites' : (RECITERS.find((r) => r.id === value)?.groups[0] ?? 'all'),
  )
  const shown =
    filter === 'all'
      ? RECITERS
      : filter === 'favorites'
        ? favorites.map((id) => RECITERS.find((r) => r.id === id)).filter((r) => r !== undefined)
        : RECITERS.filter((r) => r.groups.includes(filter))

  return (
    <div className="reciter-picker">
      <div className="chips compact book-chips" role="radiogroup" aria-label="نوع التلاوة">
        {(
          [
            ['favorites', `★ المفضّلون${favorites.length ? ` (${arabicDigits(favorites.length)})` : ''}`],
            ['all', 'الكل'],
            ...GROUPS,
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button key={id} role="radio" aria-checked={filter === id} className="chip" onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      {filter === 'favorites' && !shown.length && (
        <p className="muted">اضغط النجمة بجانب أي قارئ ليظهر هنا أولًا.</p>
      )}
      <div className="reciter-list">
        {shown.map((r) => {
          const fav = favorites.includes(r.id)
          return (
            <div key={r.id} className="reciter-row">
              <button className="reciter" aria-pressed={value === r.id} onClick={() => onChange(r.id)}>
                <span>{r.name}</span>
                {r.note && <small>{r.note}</small>}
              </button>
              <button
                className={'icon-button star' + (fav ? ' on' : '')}
                aria-label={fav ? `إزالة ${r.name} من المفضّلين` : `إضافة ${r.name} إلى المفضّلين`}
                aria-pressed={fav}
                onClick={() => toggleFavorite(r.id)}
              >
                <Icon name={fav ? 'star' : 'starOutline'} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
