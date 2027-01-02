import { useState } from 'react'
import { useQuran } from '../lib/context'
import { player, playerSettings, playerState, playlist } from '../lib/player'
import { arabicDigits } from '../lib/quran'
import { useStore } from '../lib/store'
import { Icon } from './Icon'
import { PlayerSheet } from './PlayerSheet'
import { t } from '../lib/i18n'

export function PlayerBar() {
  const q = useQuran()
  const state = useStore(playerState)
  const settings = useStore(playerSettings)
  const list = useStore(playlist)
  const [open, setOpen] = useState(false)
  if (state.status === 'idle' || !state.pos) return open ? <PlayerSheet onClose={() => setOpen(false)} /> : null

  const { pos } = state
  const surah = q.surahs[q.surahOf(pos.i)]
  const repeat =
    settings.ayahRepeat !== 1 ? t(' • تكرار {0}', settings.ayahRepeat === 0 ? '∞' : `${arabicDigits(pos.ayahPass)}/${arabicDigits(settings.ayahRepeat)}`) : ''
  const label =
    state.status === 'error'
      ? t('تعذّر تحميل التلاوة – تأكد من الإنترنت')
      : state.status === 'waiting'
        ? t('دورك… ردّد الآية')
        : `${player.currentReciter().name}${repeat}${
            state.list !== null ? t(' • القائمة {0}/{1}', arabicDigits(state.list + 1), arabicDigits(list.length)) : ''
          }`
  const playing = state.status === 'playing' || state.status === 'loading' || state.status === 'waiting'

  return (
    <>
      <div className="player-bar" onClick={(e) => e.stopPropagation()}>
        <button className="icon-button play-button" aria-label={playing ? t('إيقاف مؤقت') : t('تشغيل')} onClick={() => player.toggle()}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <div className="player-info">
          <span className="player-title">
            {pos.basmala ? t('البسملة') : t('{0} • آية {1}', surah.name, arabicDigits(q.ayahNo(pos.i)))}
            {state.status === 'loading' && <span className="dot-loader" aria-hidden="true" />}
          </span>
          <span className={'player-sub' + (state.status === 'error' ? ' error' : '')}>{label}</span>
        </div>
        <button className="icon-button" aria-label={t('الآية السابقة')} onClick={() => player.skip(-1)}>
          <Icon name="skipRight" />
        </button>
        <button className="icon-button" aria-label={t('الآية التالية')} onClick={() => player.skip(1)}>
          <Icon name="skipLeft" />
        </button>
        <button className="icon-button" aria-label={t('إعدادات التلاوة')} onClick={() => setOpen(true)}>
          <Icon name="tune" />
        </button>
        <button className="icon-button" aria-label={t('إيقاف')} onClick={() => player.stop()}>
          <Icon name="close" />
        </button>
      </div>
      {open && <PlayerSheet onClose={() => setOpen(false)} />}
    </>
  )
}
