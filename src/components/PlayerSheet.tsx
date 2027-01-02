import { type PlayerSettings, type Until, player, playerSettings } from '../lib/player'
import { navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { ReciterPicker } from './ReciterPicker'
import { Choice, Sheet } from './Sheet'
import { t } from '../lib/i18n'

export function PlayerSheet({ onClose }: { onClose: () => void }) {
  const s = useStore(playerSettings)
  const set = (patch: Partial<PlayerSettings>) => {
    playerSettings.set((prev) => ({ ...prev, ...patch }))
    player.refreshSettings()
  }

  return (
    <Sheet title={t('إعدادات التلاوة')} onClose={onClose}>
      <div className="field">
        <div className="field-label">{t('القارئ')}</div>
        <ReciterPicker value={s.reciter} onChange={(reciter) => set({ reciter })} />
      </div>
      <button
        className="button secondary"
        onClick={() => {
          onClose()
          navigate('playlist')
        }}
      >
        {t('قائمة التشغيل: سور متتالية بقرّاء تختارهم')}</button>
      <Choice<Until>
        label={t('التشغيل حتى')}
        value={s.until}
        options={[
          ['page', t('نهاية الصفحة')],
          ['surah', t('نهاية السورة')],
          ['juz', t('نهاية الجزء')],
          ['end', t('متواصل')],
        ]}
        onChange={(until) => set({ until })}
      />
      <Choice
        label={t('تكرار كل آية')}
        value={s.ayahRepeat}
        options={[
          [1, t('١')],
          [2, t('٢')],
          [3, t('٣')],
          [5, t('٥')],
          [10, t('١٠')],
          [0, '∞'],
        ]}
        onChange={(ayahRepeat) => set({ ayahRepeat })}
      />
      <Choice
        label={t('تكرار المقطع كله')}
        value={s.rangeRepeat}
        options={[
          [1, t('١')],
          [2, t('٢')],
          [3, t('٣')],
          [5, t('٥')],
          [0, '∞'],
        ]}
        onChange={(rangeRepeat) => set({ rangeRepeat })}
      />
      <Choice
        label={t('مهلة بعد كل آية لتردّدها')}
        value={s.gap}
        options={[
          [0, t('بدون')],
          [3, t('٣ ث')],
          [5, t('٥ ث')],
          [10, t('١٠ ث')],
          [20, t('٢٠ ث')],
        ]}
        onChange={(gap) => set({ gap })}
      />
      <Choice
        label={t('السرعة')}
        value={s.speed}
        options={[
          [0.75, t('٠٫٧٥×')],
          [1, t('١×')],
          [1.25, t('١٫٢٥×')],
          [1.5, t('١٫٥×')],
        ]}
        onChange={(speed) => set({ speed })}
      />
      <label className="toggle-row">
        <input type="checkbox" checked={s.follow} onChange={(e) => set({ follow: e.target.checked })} />
        <span>{t('تتبّع التلاوة: تلوين الآية وتقليب الصفحات تلقائيًا')}</span>
      </label>
      <button
        className="button secondary"
        onClick={() => {
          onClose()
          navigate('downloads')
        }}
      >
        {t('تحميل السور للاستماع بدون إنترنت')}</button>
      <p className="muted">{t('التلاوات من موقع EveryAyah، وتعمل بدون إنترنت بعد تحميلها.')}</p>
    </Sheet>
  )
}
