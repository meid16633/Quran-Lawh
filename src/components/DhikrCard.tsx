import type { Dhikr } from '../data/adhkar'
import { count, type Forms } from '../lib/arabic'
import { useQuran } from '../lib/context'
import { favourites, toggleFavourite } from '../lib/duas'
import { arabicDigits, mushafDigits } from '../lib/quran'
import { navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { verseOnly } from '../lib/words'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

const timesWord: Forms = { one: 'مرة واحدة', two: 'مرتان', few: 'مرات', many: 'مرة', en: ['time', 'times'] }

interface Props {
  dhikr: Dhikr
  favKey: string
  /** Where it is, shown above it in search results and favourites. */
  place?: string
  /** How many times it was said; left out where it is not counted (duas for occasions, search results). */
  n?: number
  onTap?: () => void
  cardRef?: (el: HTMLElement | null) => void
}

/** One dhikr: its words (or verses from the mushaf), where it is from, a star, and its counter. */
export function DhikrCard({ dhikr: d, favKey, place, n, onTap, cardRef }: Props) {
  const favs = useStore(favourites)
  const starred = favs.includes(favKey)
  const counted = n !== undefined && onTap
  const finished = counted && d.times > 0 && n >= d.times
  return (
    <section className={'card dhikr' + (finished ? ' done' : '')} ref={cardRef}>
      {place && <span className="dhikr-place">{place}</span>}
      {(d.title || d.note) && (
        <span className="dhikr-top">
          {d.title && <span className="dhikr-head">{d.title}</span>}
          {d.note && <span className="dhikr-note">{d.note}</span>}
        </span>
      )}
      {d.verses && <Verses of={d.verses} />}
      {d.passages?.map((p) => (
        <Verses key={p[0]} of={p} />
      ))}
      {d.surahs && <Surahs list={d.surahs} />}
      {d.text && <p className="dhikr-text plain">{d.text}</p>}
      <div className="dhikr-foot">
        <span className="muted">{d.source}</span>
        <button
          className={'icon-button dhikr-star' + (starred ? ' on' : '')}
          aria-label={starred ? t('إزالة من المفضلة') : t('إضافة إلى المفضلة')}
          aria-pressed={starred}
          onClick={() => toggleFavourite(favKey)}
        >
          <Icon name={starred ? 'star' : 'starOutline'} size={22} />
        </button>
        {counted && (
          <button className="dhikr-count" disabled={!!finished} onClick={onTap}>
            {finished ? (
              <>
                <Icon name="check" /> {t('تم')}</>
            ) : d.times === 0 ? (
              n === 0 ? (
                t('سبّح')
              ) : (
                arabicDigits(n)
              )
            ) : d.times === 1 ? (
              d.verses || d.passages || d.surahs ? (
                t('قرأته')
              ) : (
                t('قلته')
              )
            ) : n === 0 ? (
              count(d.times, timesWord)
            ) : (
              <>
                {arabicDigits(n)} <small>{t('من {0}', arabicDigits(d.times))}</small>
              </>
            )}
          </button>
        )}
      </div>
    </section>
  )
}

/** The verses from the mushaf; a whole surah opens with the basmala. */
export function Verses({ of: [surah, from, to] }: { of: [number, number, number] }) {
  const q = useQuran()
  const start = q.surahStarts[surah - 1]
  return (
    <>
      {from === 1 && surah !== 1 && surah !== 9 && <p className="dhikr-text basmala-line">{verseOnly(q.text[0])}</p>}
      <p className="dhikr-text">
        {Array.from(
          { length: to - from + 1 },
          (_, k) => `${verseOnly(q.text[start + from - 1 + k])}\u00A0${mushafDigits(from + k)}`,
        ).join(' ')}
      </p>
    </>
  )
}

/** Whole surahs are read in the mushaf. */
function Surahs({ list }: { list: number[] }) {
  const q = useQuran()
  return (
    <div className="chips">
      {list.map((s) => (
        <button key={s} className="chip" onClick={() => navigate(`read/${q.pageOf(q.surahStarts[s - 1])}`)}>
          <Icon name="book" size={16} /> {t('اقرأ سورة')}{' '}{q.surahs[s - 1].name}
        </button>
      ))}
    </div>
  )
}
