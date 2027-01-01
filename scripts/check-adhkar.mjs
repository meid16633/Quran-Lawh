// Checks src/data/adhkar.ts: the words of every dhikr, ignoring diacritics, punctuation and the spelling of hamza and
// alef, must appear in order in one hadith of each book it is attributed to. Where the hadith gives the words of the
// other time of day, or a narrator's remark splits them, the `check` parts are looked up instead, and together they must
// be the same dhikr once morning and evening words are made alike. The books (from Sunnah.com, as packaged in
// https://github.com/AhmedBaset/hadith-json) are only read here, never shipped.
//
//   node --experimental-strip-types scripts/check-adhkar.mjs <hadith-json checkout>
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2]
if (!root) {
  console.error('usage: node --experimental-strip-types scripts/check-adhkar.mjs <hadith-json checkout>')
  process.exit(1)
}
const { ADHKAR_DAILY } = await import('../src/data/adhkar.ts')

const bare = (s) =>
  s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/[^ء-ي ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Morning and evening words made alike. */
const ALIKE = { امسينا: 'اصبحنا', امسي: 'اصبح', وامسي: 'واصبح', امسيت: 'اصبحت', الليله: 'اليوم', هذه: 'هذا' }
const HER = /^(و?(?:بعد|في|فتح|نصر|نور|بركت|هدا))ها$/
const alike = (s) =>
  s
    .split(' ')
    .map((w) => ALIKE[w] ?? w.replace(HER, '$1ه'))
    .join(' ')

const FILES = {
  البخاري: 'the_9_books/bukhari',
  مسلم: 'the_9_books/muslim',
  'أبو داود': 'the_9_books/abudawud',
  الترمذي: 'the_9_books/tirmidhi',
  'ابن ماجه': 'the_9_books/ibnmajah',
  'الأدب المفرد': 'other_books/aladab_almufrad',
}
const books = Object.fromEntries(
  Object.entries(FILES).map(([name, f]) => [
    name,
    JSON.parse(readFileSync(join(root, 'db/by_book', `${f}.json`), 'utf8')).hadiths.map((h) => [h.idInBook, ` ${bare(h.arabic)} `]),
  ]),
)

let failed = 0
for (const d of ADHKAR_DAILY) {
  if (!d.text) continue
  const parts = (d.check ?? [d.text]).map(bare)
  if (d.check && alike(parts.join(' ')) !== alike(bare(d.text))) {
    failed++
    console.log(`NOT THE SAME as its check: ${d.text}`)
  }
  for (const name of Object.keys(FILES).filter((n) => d.source.split(/ و(?=ا|أ|م)/).includes(n) || d.source === n)) {
    const found = books[name].filter(([, t]) => parts.every((p) => new RegExp(` (?:و|ف|ل)?${p} `).test(t)))
    if (!found.length) failed++
    console.log(`${found.length ? 'ok ' : 'NOT FOUND'} ${name.padEnd(12)} ${d.id.padEnd(10)} ${(d.when ?? 'both').padEnd(8)} ${found.slice(0, 4).map(([n]) => n).join(', ')}`)
  }
  if (!Object.keys(FILES).some((n) => d.source.includes(n))) {
    failed++
    console.log(`no known book in «${d.source}»`)
  }
}
if (failed) {
  console.error(`${failed} problems`)
  process.exit(1)
}
console.log('every dhikr was found in its book')
