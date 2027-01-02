import { contentBase, getJson } from './content'
import { Quran, type QuranData } from './quran'
import { t } from './i18n'

/**
 * The other riwayat of the Quran, as the King Fahd Complex publishes them (built by scripts/build-editions.mjs). Each
 * is fetched from the app's own site the first time it is opened, with its own font, and then kept on the device.
 * They are for reading only: bookmarks, the wird, memorization and listening stay with the Hafs mushaf of the app.
 */
export interface Edition {
  id: string
  name: string
  /** Who reads with it today, for the list. */
  where: string
}

export const EDITIONS: Edition[] = [
  { id: 'warsh', name: t('ورش عن نافع'), where: t('المغرب العربي وغرب إفريقيا') },
  { id: 'qaloon', name: t('قالون عن نافع'), where: t('ليبيا وتونس وبعض موريتانيا') },
  { id: 'doori', name: t('الدوري عن أبي عمرو'), where: t('السودان وشرق إفريقيا') },
  { id: 'soosi', name: t('السوسي عن أبي عمرو'), where: t('لطلاب علم القراءات') },
  { id: 'shouba', name: t('شعبة عن عاصم'), where: t('لطلاب علم القراءات') },
  { id: 'bazzi', name: t('البزي عن ابن كثير'), where: t('لطلاب علم القراءات') },
  { id: 'qumbul', name: t('قنبل عن ابن كثير'), where: t('لطلاب علم القراءات') },
]

export const editionById = (id: string) => EDITIONS.find((e) => e.id === id) ?? null

/** The family name each riwaya's font is added under. */
export const editionFont = (id: string) => `Lawh ${id}`

const fontUrl = (id: string) => `${contentBase()}editions/${id}.woff2`
export const editionUrl = (id: string) => `${contentBase()}editions/${id}.json`

const loaded = new Map<string, Promise<Quran>>()

async function loadFont(id: string) {
  if (typeof FontFace === 'undefined') return
  const family = editionFont(id)
  if ([...document.fonts].some((f) => f.family === family || f.family === `"${family}"`)) return
  // The font file is kept with the text (Cache Storage), so it opens offline after the first time.
  let source: string | ArrayBuffer = `url(${fontUrl(id)})`
  try {
    const cache = await caches.open('lawh-content-v1')
    let res = await cache.match(fontUrl(id))
    if (!res) {
      const net = await fetch(fontUrl(id))
      if (net.ok) {
        await cache.put(fontUrl(id), net.clone())
        res = net
      }
    }
    if (res) source = await res.arrayBuffer()
  } catch {
    // fall back to the browser's own fetch of the font
  }
  const face = new FontFace(family, source)
  await face.load()
  document.fonts.add(face)
}

/** The riwaya's text, ready to show (its font loaded, so the pages are measured with it). */
export function loadEdition(id: string): Promise<Quran> {
  let p = loaded.get(id)
  if (!p) {
    p = Promise.all([getJson<QuranData>(editionUrl(id)), loadFont(id)])
      .then(([data]) => new Quran(data, null))
      .catch((e) => {
        loaded.delete(id)
        throw e
      })
    loaded.set(id, p)
  }
  return p
}
