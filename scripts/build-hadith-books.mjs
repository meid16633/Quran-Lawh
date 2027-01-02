// Builds public/content/hadith/: the complete books of hadith, read on demand (one file per kitab).
//
//   git clone --filter=blob:none --no-checkout https://github.com/fawazahmed0/hadith-api /tmp/hadith-api
//   git -C /tmp/hadith-api checkout df57907be35291c91ad6a6691180e22ca9920784 -- editions/ara-bukhari.min.json editions/ara-muslim.min.json
//   git clone --depth 1 https://github.com/AhmedBaset/hadith-json /tmp/hadith-json        (70b83d6, names of the kitabs)
//   git clone --filter=blob:none --no-checkout https://github.com/OpenITI/0275AH /tmp/oi275
//   git -C /tmp/oi275 checkout -- data/0256Bukhari/0256Bukhari.Sahih/0256Bukhari.Sahih.Shamela0001681-ara1 \
//     data/0261Muslim/0261Muslim.Sahih/0261Muslim.Sahih.Shamela0001727-ara1.mARkdown
//   node scripts/build-hadith-books.mjs /tmp/hadith-api /tmp/hadith-json /tmp/oi275
//
// The text shipped is that of fawazahmed0/hadith-api, released into the public domain (The Unlicense). Every hadith is
// checked against a second, independent transcription of the same book, al-Maktaba al-Shamela's as kept in the OpenITI
// corpus: each clause of the hadith (between punctuation marks), ignoring diacritics, the spelling of hamza and alef,
// and formulas such as «صلى الله عليه وسلم», must be found in order in the book, with at most 4 words of the book
// between two of its words (the same test as scripts/build-hadith.mjs). A hadith with a single clause not found is left
// out, and the count is written in the index. OpenITI is only read here, never shipped.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [apiRoot, jsonRoot, oiRoot] = process.argv.slice(2)
if (!apiRoot || !jsonRoot || !oiRoot) {
  console.error('usage: node scripts/build-hadith-books.mjs <hadith-api> <hadith-json> <OpenITI 0275AH>')
  process.exit(1)
}

const BOOKS = [
  {
    id: 'bukhari',
    title: 'صحيح البخاري',
    author: 'الإمام محمد بن إسماعيل البخاري (ت ٢٥٦ هـ)',
    numbering: 'ترقيم فتح الباري',
    edition: 'ara-bukhari',
    names: 'the_9_books/bukhari',
    check: 'data/0256Bukhari/0256Bukhari.Sahih/0256Bukhari.Sahih.Shamela0001681-ara1',
  },
  {
    id: 'muslim',
    title: 'صحيح مسلم',
    author: 'الإمام مسلم بن الحجاج النيسابوري (ت ٢٦١ هـ)',
    numbering: 'ترقيم محمد فؤاد عبد الباقي',
    edition: 'ara-muslim',
    names: 'the_9_books/muslim',
    check: 'data/0261Muslim/0261Muslim.Sahih/0261Muslim.Sahih.Shamela0001727-ara1.mARkdown',
  },
]

export const bare = (s) =>
  s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤئء]/g, '')
    .replace(/[^ء-ي ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const FORMULA = / (صلي الله عليه و ?سلم|رضي الله عنه(ما|م|ا)?|عز و ?جل|تبارك و ?تعالي|تعالي|سبحانه)(?= )/g
const tokens = (s) => ` ${bare(s)} `.replace(FORMULA, ' ').replace(FORMULA, ' ').trim().split(' ').filter(Boolean)
const GAP = 4

/** A test for clauses against one book's words, with an index of where each word occurs. */
function finder(book) {
  const at = new Map()
  book.forEach((w, i) => (at.get(w) ?? at.set(w, []).get(w)).push(i))
  return (clause) => {
    for (const s of at.get(clause[0]) ?? []) {
      let j = s
      let k = 1
      for (; k < clause.length; k++) {
        let f = -1
        for (let x = j + 1; x <= Math.min(book.length - 1, j + 1 + GAP); x++)
          if (book[x] === clause[k]) {
            f = x
            break
          }
        if (f < 0) break
        j = f
      }
      if (k === clause.length) return true
    }
    return false
  }
}

const DIGITS = '٠١٢٣٤٥٦٧٨٩'
const arabic = (n) => String(n).replace(/\d/g, (d) => DIGITS[d])
const tidy = (t) =>
  t
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([،,.:؛])/g, '$1')
    .trim()
const titleCase = (s) => s.toLowerCase().replace(/[^a-z]/g, '')

const root = new URL('../public/content/hadith/', import.meta.url).pathname
for (const b of BOOKS) {
  const ed = JSON.parse(readFileSync(join(apiRoot, 'editions', `${b.edition}.min.json`), 'utf8'))
  const names = JSON.parse(readFileSync(join(jsonRoot, 'db/by_book', `${b.names}.json`), 'utf8')).chapters
  const byEnglish = new Map(names.map((c) => [titleCase(c.english), c.arabic]))
  const src = readFileSync(join(oiRoot, b.check), 'utf8')
    .split('\n')
    .filter((l) => l.startsWith('# ') || l.startsWith('~~'))
    .map((l) => l.replace(/^(# |~~)/, '').replace(/PageV\d+P\d+/g, ''))
    .join(' ')
  const found = finder(tokens(src))

  const dir = join(root, b.id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const starts = Object.entries(ed.metadata.section_details)
    .filter(([, d]) => d.hadithnumber_last > 0)
    .map(([k, d]) => [d.hadithnumber_first, Number(k)])
    .sort((x, y) => x[0] - y[0])
  const kitabOf = (h) => starts.filter(([first]) => first <= Math.floor(h.hadithnumber)).pop()?.[1]
  const kitabs = []
  let total = 0
  let kept = 0
  const left = []
  for (const [key, english] of Object.entries(ed.metadata.sections)) {
    const n = Number(key)
    // By the numbers each kitab starts at (the references of a few hadiths point to no kitab).
    const hadiths = ed.hadiths.filter((h) => kitabOf(h) === n && h.text.trim())
    if (!hadiths.length) continue
    const title = n === 0 ? 'المقدمة' : byEnglish.get(titleCase(english))
    if (!title) throw new Error(`${b.id}: no Arabic name for «${english}»`)
    const out = []
    for (const h of hadiths) {
      total++
      const clauses = h.text
        .split(/[.،,:؛?!"\n«»()[\]]/)
        .map(tokens)
        .filter((c) => c.length >= 2)
      const missing = clauses.find((c) => !found(c))
      if (missing || !clauses.length) {
        left.push(h.hadithnumber)
        continue
      }
      kept++
      // The number it is cited by: Fath al-Bari's for al-Bukhari, Abd al-Baqi's for Muslim (none in Muslim's preface).
      const num = b.id === 'muslim' ? (h.arabicnumber ? Math.floor(Number(h.arabicnumber)) : 0) : Math.floor(h.hadithnumber)
      out.push([num ? arabic(num) : '', tidy(h.text)])
    }
    writeFileSync(join(dir, `${n}.json`), JSON.stringify(out))
    const nums = out.map(([num]) => num).filter(Boolean)
    kitabs.push({ n, title: tidy(title), count: out.length, total: hadiths.length, first: nums[0] ?? '', last: nums.at(-1) ?? '' })
  }
  writeFileSync(
    join(dir, 'index.json'),
    JSON.stringify({ id: b.id, title: b.title, author: b.author, numbering: b.numbering, total, kept, kitabs }),
  )
  const all = ed.hadiths.filter((h) => h.text.trim()).length
  if (all !== total) throw new Error(`${b.id}: ${all - total} hadiths fall in no kitab`)
  console.log(`${b.id}: kept ${kept} of ${total} hadiths (${((kept / total) * 100).toFixed(1)}%), ${kitabs.length} kitabs`)
}
