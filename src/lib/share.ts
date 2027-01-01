/** Where the app is installed from (see the README): the iPhone web app, with the Android download on the same page. */
export const APP_URL = 'https://meid16633.github.io/Quran-Lawh/'

/**
 * Where «تواصل معنا» leads. For now the project's public page for questions and suggestions on GitHub.
 * TODO(Mohamed): replace with the address he chooses.
 */
export const CONTACT_URL = 'https://github.com/meid16633/Quran-Lawh/issues'

const TEXT = 'لَوْح: مصحف مجاني بلا إعلانات، للقراءة والحفظ والمراجعة والأذكار، يعمل بدون إنترنت.'

/** The system's share sheet where there is one; otherwise the link is copied. */
export async function shareApp(): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title: 'لَوْح', text: TEXT, url: APP_URL })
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
