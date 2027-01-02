import { PRAYER_NAMES, clock, remaining } from '../lib/prayer'
import { prayerPrefs } from '../lib/prayerPrefs'
import { navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { usePrayerTimes } from '../lib/useNow'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

/** The next prayer, in the line above the mushaf page: its time, or the minutes left once it is within the hour. */
export function NextPrayer() {
  const { inReader } = useStore(prayerPrefs)
  const { times, now } = usePrayerTimes()
  if (!times || !inReader) return <Icon name="tune" size={16} />
  const left = times.next.at.getTime() - now.getTime()
  return (
    <button
      className={'next-prayer' + (left <= 15 * 60_000 ? ' soon' : '')}
      aria-label={t('مواقيت الصلاة')}
      onClick={(e) => {
        e.stopPropagation()
        navigate('prayer')
      }}
    >
      {PRAYER_NAMES[times.next.id]} {left < 60 * 60_000 ? t('بعد {0}', remaining(left)) : clock(times.next.at)}
    </button>
  )
}
