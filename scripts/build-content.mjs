// Builds the books read on demand (public/content/): more tafsirs, the sciences of the ayah and translations.
// They are not precached and not bundled in the Android app; the app fetches a surah when it is opened and keeps it
// on the device (see src/lib/content.ts). The sources, pinned:
//
//   git clone --filter=blob:none --sparse https://github.com/spa5k/tafsir_api /tmp/tafsir_api
//   git -C /tmp/tafsir_api checkout 3dc9adbd08e899343a55ae1883fb32dc6fa2e480
//   git -C /tmp/tafsir_api sparse-checkout set $(node --experimental-strip-types scripts/build-content.mjs --slugs)
//   npm pack quran-json@3.1.2 && tar xzf quran-json-3.1.2.tgz -C /tmp/quran-json
//   node --experimental-strip-types scripts/build-content.mjs /tmp/tafsir_api /tmp/quran-json/package
//
// Each book is public domain (its author died centuries ago; al-Sa'di in 1956), or, for the translations, free for
// non-commercial use with credit (Tanzil's terms). See the README for each source and its terms.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOOKS, TRANSLATIONS } from '../src/data/books.ts'

export const TAFSIR_API_COMMIT = '3dc9adbd08e899343a55ae1883fb32dc6fa2e480'

if (process.argv[2] === '--slugs') {
  console.log(BOOKS.map((b) => `tafsir/${b.slug}`).join(' '))
  process.exit(0)
}
const [tafsirRoot, quranJsonRoot] = process.argv.slice(2)
if (!tafsirRoot || !quranJsonRoot) {
  console.error('usage: node scripts/build-content.mjs <tafsir_api checkout> <quran-json package>')
  process.exit(1)
}

const quran = JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8'))
const out = new URL('../public/content/', import.meta.url).pathname
let failed = false

/**
 * One surah of a book: [first ayah, last ayah, text] groups, 1-based. The source repeats the text of a passage on each
 * of its ayahs; here it is kept once with the range it covers. Ayahs with nothing to say (asbab al-nuzul, i'rab) are
 * simply absent. The text itself is kept exactly as published.
 */
export function groups(entries, ayahs) {
  const byAyah = new Map()
  for (const e of entries) {
    const text = (e.text ?? '').trim()
    if (text && e.ayah >= 1 && e.ayah <= ayahs && !byAyah.has(e.ayah)) byAyah.set(e.ayah, text)
  }
  const g = []
  for (let a = 1; a <= ayahs; a++) {
    const t = byAyah.get(a)
    if (!t) continue
    const last = g[g.length - 1]
    if (last && last[1] === a - 1 && last[2] === t) last[1] = a
    else g.push([a, a, t])
  }
  return g
}

for (const book of BOOKS) {
  const dir = join(out, 'tafsir', book.id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  let covered = 0
  let bytes = 0
  quran.surahs.forEach((s, si) => {
    const entries = JSON.parse(readFileSync(join(tafsirRoot, 'tafsir', book.slug, `${si + 1}.json`), 'utf8'))
    const g = groups(entries, s.ayahs)
    for (const [a, b] of g) covered += b - a + 1
    const json = JSON.stringify(g)
    bytes += json.length
    writeFileSync(join(dir, `${si + 1}.json`), json)
  })
  const share = covered / quran.text.length
  if (book.full && share < 0.95) {
    console.error(`${book.id}: only ${(share * 100).toFixed(1)}% of the ayahs have text`)
    failed = true
  }
  console.log(`${book.id.padEnd(10)} ${(share * 100).toFixed(1).padStart(5)}% of ayahs, ${(bytes / 1e6).toFixed(1)} MB`)
}

for (const t of TRANSLATIONS) {
  const src = JSON.parse(readFileSync(join(quranJsonRoot, 'dist', `quran_${t.id}.json`), 'utf8'))
  const text = src.flatMap((s) => s.verses.map((v) => v.translation.trim()))
  if (text.length !== quran.text.length || text.some((x) => !x)) {
    console.error(`${t.id}: ${text.length} verses, some empty`)
    failed = true
  }
  // The surahs and ayah counts must line up with ours.
  src.forEach((s, si) => {
    if (s.verses.length !== quran.surahs[si].ayahs) {
      console.error(`${t.id}: surah ${si + 1} has ${s.verses.length} verses`)
      failed = true
    }
  })
  mkdirSync(join(out, 'translation'), { recursive: true })
  writeFileSync(join(out, 'translation', `${t.id}.json`), JSON.stringify(text))
  console.log(`${t.id.padEnd(10)} ${text.length} verses`)
}

if (failed) process.exit(1)
