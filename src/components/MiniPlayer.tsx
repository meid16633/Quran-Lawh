import { useQuran } from '../lib/context'
import { player, playerSettings, playerState } from '../lib/player'
import { arabicDigits } from '../lib/quran'
import { useStore } from '../lib/store'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

/** Times each ayah plays, in the order the repeat button goes through them (0 is without end). */
const REPEATS = [1, 3, 0]

export function nextRepeat(current: number): number {
  const at = REPEATS.indexOf(current)
  return REPEATS[(at + 1) % REPEATS.length]
}

/**
 * The player made small while reading: beside the page number, faded, with play and repeat. A tap on the ayah
 * brings back the whole player.
 */
export function MiniPlayer({ side, onExpand }: { side: 'left' | 'right'; onExpand: () => void }) {
  const q = useQuran()
  const state = useStore(playerState)
  const settings = useStore(playerSettings)
  if (state.status === 'idle' || !state.pos) return null
  const playing = state.status === 'playing' || state.status === 'loading' || state.status === 'waiting'
  const repeat = settings.ayahRepeat
  return (
    <div className={'mini-player ' + side} onClick={(e) => e.stopPropagation()}>
      <button className="mini-button play" aria-label={playing ? t('إيقاف مؤقت') : t('تشغيل')} onClick={() => player.toggle()}>
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </button>
      <button className="mini-label" onClick={onExpand}>
        {state.status === 'error' ? t('تعذّر التحميل') : state.pos.basmala ? t('البسملة') : t('آية {0}', arabicDigits(q.ayahNo(state.pos.i)))}
        {state.status === 'loading' && <span className="dot-loader" aria-hidden="true" />}
      </button>
      <button
        className={'mini-button repeat' + (repeat !== 1 ? ' on' : '')}
        aria-label={repeat === 1 ? t('تكرار الآية') : t('تكرار الآية {0}', repeat === 0 ? 'بلا توقف' : arabicDigits(repeat))}
        onClick={() => {
          playerSettings.set((s) => ({ ...s, ayahRepeat: nextRepeat(s.ayahRepeat) }))
          player.refreshSettings()
        }}
      >
        <Icon name="repeat" size={17} />
        {repeat !== 1 && <b>{repeat === 0 ? '∞' : arabicDigits(repeat)}</b>}
      </button>
    </div>
  )
}
