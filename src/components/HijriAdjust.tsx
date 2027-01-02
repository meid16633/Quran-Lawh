import { hijri } from '../lib/hijri'
import { arabicDigits } from '../lib/quran'
import { settings, useStore } from '../lib/store'
import { t } from '../lib/i18n'

/** Moves the Hijri date a day or two, for where the month was seen to begin earlier or later than Umm al-Qura. */
export function HijriAdjust() {
  const s = useStore(settings)
  const offset = s.hijriOffset ?? 0
  const h = hijri(new Date(), offset)
  const set = (v: number) => settings.set((p) => ({ ...p, hijriOffset: Math.max(-2, Math.min(2, v)) }))
  return (
    <div className="hijri-adjust">
      <div className="stepper">
        <button className="icon-button" aria-label={t('يوم أقل')} disabled={offset <= -2} onClick={() => set(offset - 1)}>
          −
        </button>
        <span className="stepper-value">
          {offset === 0
            ? t('بلا تعديل')
            : `${offset > 0 ? '+' : '−'}${arabicDigits(Math.abs(offset))} ${Math.abs(offset) === 1 ? t('يوم') : t('يومان')}`}
        </span>
        <button className="icon-button" aria-label={t('يوم أكثر')} disabled={offset >= 2} onClick={() => set(offset + 1)}>
          +
        </button>
      </div>
      <p className="muted">
        {t('التاريخ بتقويم أم القرى')}{h ? t('، ويصير بعد التعديل: {0}', h.text) : ''}{t('. عدّله إن ثبتت رؤية الهلال في بلدك قبله أو بعده.')}</p>
    </div>
  )
}
