/**
 * The language of the app's interface. The Quran text, the hadiths and the adhkar are always shown in Arabic as they
 * are; only the words around them (buttons, titles, messages) are translated. Every string of the interface is written
 * in Arabic in the code and passed through t(); the other languages look it up in their dictionary (src/i18n/), and a
 * string a dictionary lacks is shown in Arabic. Changing the language reloads the app, so every string, including those
 * worked out when a module loads, follows it.
 */
import { EN } from '../i18n/en'

export type Lang = 'ar' | 'en'

export const LANGUAGES: { id: Lang; name: string; dir: 'rtl' | 'ltr' }[] = [
  { id: 'ar', name: 'العربية', dir: 'rtl' },
  { id: 'en', name: 'English', dir: 'ltr' },
]

const KEY = 'lawh:lang'

function stored(): Lang {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return LANGUAGES.some((l) => l.id === v) ? v : 'ar'
  } catch {
    return 'ar'
  }
}

/** The interface language, fixed for this run of the app. */
export const lang: Lang = stored()
export const dir: 'rtl' | 'ltr' = LANGUAGES.find((l) => l.id === lang)!.dir
/** For dates and times (toLocaleDateString and the like). */
export const locale = lang === 'ar' ? 'ar-EG' : 'en-GB'
/** For Hijri dates by the Umm al-Qura calendar. */
export const hijriLocale = lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura-nu-arab' : 'en-GB-u-ca-islamic-umalqura'

const DICTIONARIES: Record<Exclude<Lang, 'ar'>, Record<string, string>> = { en: EN }
const dictionary: Record<string, string> | null = lang === 'ar' ? null : DICTIONARIES[lang]

/**
 * The interface string written in Arabic as `ar`, in the current language. `{0}`, `{1}`... stand for the values given
 * after it, so a sentence keeps its own word order in each language.
 */
export function t(ar: string, ...values: (string | number)[]): string {
  const s = dictionary?.[ar] ?? ar
  return values.length ? s.replace(/\{(\d+)\}/g, (m, k) => (k < values.length ? String(values[k]) : m)) : s
}

/** Switches the interface language; the app starts again in it. */
export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // stays as it is
  }
  location.reload()
}
