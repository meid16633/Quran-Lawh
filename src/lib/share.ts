import { t } from './i18n'
/** Where the app is installed from (see the README): the iPhone web app, with the Android download on the same page. */
export const APP_URL = 'https://meid16633.github.io/Quran-Lawh/'

/** The app's address for questions and suggestions («تواصل معنا»). */
export const CONTACT_EMAIL = 'quranlawh@gmail.com'
export const CONTACT_URL = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('لوح'))}`

const TEXT = t('لَوْح: مصحف مجاني بلا إعلانات، للقراءة والحفظ والمراجعة والأذكار، يعمل بدون إنترنت.')

/** The system's share sheet where there is one; otherwise the link is copied. */
export async function shareApp(): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title: t('لَوْح'), text: TEXT, url: APP_URL })
      return 'shared'
    }
  } catch (e) {
    // Closing the sheet is not a failure.
    if ((e as Error).name === 'AbortError') return 'shared'
  }
  try {
    await navigator.clipboard.writeText(`${TEXT}\n${APP_URL}`)
    return 'copied'
  } catch {
    return 'failed'
  }
}
