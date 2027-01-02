import { APP_URL } from './share'
import { t } from './i18n'

export interface Hadith {
  /** Its number in al-Nawawi's Forty. */
  n: number
  title: string
  text: string
  /** The books al-Nawawi names; the words were checked in those we hold (scripts/build-hadith.mjs). */
  source: string
  /** Ibn Daqiq al-'Id's explanation, in paragraphs. */
  sharh: string[]
}

export interface HadithBook {
  book: string
  sharh: string
  hadiths: Hadith[]
}

let data: Promise<HadithBook> | null = null

/** Loaded on first use; the file is precached for offline use. */
export function loadHadith(): Promise<HadithBook> {
  data ??= fetch('data/hadith.json')
    .then((r) => {
      if (!r.ok) throw new Error(`hadith.json: ${r.status}`)
      return r.json() as Promise<HadithBook>
    })
    .catch((e) => {
      data = null
      throw e
    })
  return data
}

/** The words to share: the hadith, its source and where it came from. */
export function shareText(h: Hadith): string {
  return t('{0}\n\n{1}. (الأربعون النووية، الحديث {2})\n\nمن تطبيق لَوْح: {3}', h.text, h.source, h.n, APP_URL)
}

export async function shareHadith(h: Hadith): Promise<'shared' | 'copied' | 'failed'> {
  const text = shareText(h)
  try {
    if (navigator.share) {
      await navigator.share({ title: h.title, text })
      return 'shared'
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'shared'
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
