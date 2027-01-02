import { useState } from 'react'
import { currentPlace } from '../lib/location'
import { CITIES, type Place } from '../lib/prayer'
import { prayerPrefs } from '../lib/prayerPrefs'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

/** Choose where prayer times and the qibla are worked out for: the device's location (asked for here) or a city. */
export function PlacePicker({ onDone }: { onDone?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const choose = (place: Place, method?: (typeof CITIES)[number]['method']) => {
    prayerPrefs.set((p) => ({ ...p, place, method: method ?? p.method }))
    onDone?.()
  }
  return (
    <div className="place-picker">
      <button
        className="button wide"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            choose(await currentPlace())
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Icon name="pin" size={20} /> {busy ? t('جارٍ تحديد موقعك…') : t('استخدم موقعي')}
      </button>
      {error && <p className="notice">{error}</p>}
      <p className="muted">{t('أو اختر مدينة:')}</p>
      <div className="chips">
        {CITIES.map((c) => (
          <button key={c.name} className="chip" onClick={() => choose(c, c.method)}>
            {c.name}
          </button>
        ))}
      </div>
    </div>
  )
}
