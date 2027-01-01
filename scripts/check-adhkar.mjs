// Checks src/data/adhkar.ts and src/data/duas.ts: the words of every dhikr, ignoring diacritics, punctuation and the
// spelling of hamza and alef, must appear in order in one hadith of each book it is attributed to. Where the hadith gives
// the words of the other time of day, or a narrator's remark splits them, the `check` parts are looked up instead, and
// together they must be the same dhikr once morning and evening words are made alike. The `with` words must be in the
// same hadith too (for verses and surahs, they are the hadith that names them). The books (from Sunnah.com, as packaged
// in https://github.com/AhmedBaset/hadith-json) are only read here, never shipped.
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
const { allDuas } = await import('../src/data/duas.ts')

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
  النسائي: 'the_9_books/nasai',
  'ابن ماجه': 'the_9_books/ibnmajah',
  'الأدب المفرد': 'other_books/aladab_almufrad',
}
const books = Object.fromEntries(
  Object.entries(FILES).map(([name, f]) => [
    name,
    JSON.parse(readFileSync(join(root, 'db/by_book', `${f}.json`), 'utf8')).hadiths.map((h) => [h.idInBook, ` ${bare(h.arabic)} `]),
  ]),
)
const has = (t, p) => new RegExp(` (?:و|ف|ل)?${p} `).test(t)

const all = [
  ...ADHKAR_DAILY.map((d) => ({ label: `${d.id} ${d.when ?? 'both'}`, d })),
  ...allDuas().map(({ key, dhikr }) => ({ label: key, d: dhikr })),
]

let failed = 0
for (const { label, d } of all) {
  if (!d.text && !d.with) continue
  const parts = d.text ? (d.check ?? [d.text]).map(bare) : []
  const tie = (d.with ?? []).map(bare)
  if (d.check && alike(parts.join(' ')) !== alike(bare(d.text))) {
    failed++
    console.log(`NOT THE SAME as its check: ${d.text}`)
  }
  const names = Object.keys(FILES).filter((n) => d.source.split(/ و(?=ا|أ|م)/).includes(n) || d.source === n)
  for (const name of names) {
    const together = d.loose ? tie : [...parts, ...tie]
    const found = books[name].filter(([, t]) => together.every((p) => has(t, p)))
    const words = !d.loose || books[name].some(([, t]) => parts.every((p) => has(t, p)))
    const ok = found.length > 0 && words
    if (!ok) failed++
    console.log(`${ok ? 'ok ' : 'NOT FOUND'} ${name.padEnd(12)} ${label.padEnd(24)} ${found.slice(0, 4).map(([n]) => n).join(', ')}`)
  }
  if (!names.length) {
    failed++
    console.log(`no known book in «${d.source}» (${label})`)
  }
}
if (failed) {
  console.error(`${failed} problems`)
  process.exit(1)
}
console.log(`every dhikr was found in its book (${all.length})`)
