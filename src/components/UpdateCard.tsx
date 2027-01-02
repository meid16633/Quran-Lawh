import { useStore } from '../lib/store'
import { APK_URL, updateLater, updateOffer } from '../lib/update'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

/** Android only: a newer APK is out. */
export function UpdateCard() {
  const build = useStore(updateOffer)
  if (build === null) return null
  return (
    <section className="card update-card" aria-label={t('تحديث جديد')}>
      <h2>
        <Icon name="download" size={20} /> {t('يوجد تحديث جديد')}</h2>
      <p>{t('نزّل الملف ثم افتحه واختر «تحديث». لا تحذف التطبيق القديم، لتبقى علاماتك وختمتك كما هي.')}</p>
      <div className="button-row">
        <button className="button" onClick={() => window.open(APK_URL, '_blank')}>
          {t('تنزيل التحديث')}</button>
        <button className="button ghost" onClick={updateLater}>
          {t('لاحقًا')}</button>
      </div>
    </section>
  )
}
