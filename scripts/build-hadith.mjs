// Builds public/data/hadith.json: hadiths of al-Nawawi's Forty with the explanation of Ibn Daqiq al-'Id (d. 702 AH).
//
//   git clone --depth 1 https://github.com/AhmedBaset/hadith-json /tmp/hadith-json     (70b83d6)
//   git clone --filter=blob:none --no-checkout https://github.com/OpenITI/0725AH /tmp/oi725
//   git -C /tmp/oi725 sparse-checkout set --no-cone /data/0702IbnDaqiqCidQushayri/0702IbnDaqiqCidQushayri.SharhArbacinaNawawiyya/
//   git -C /tmp/oi725 checkout
//   node scripts/build-hadith.mjs /tmp/hadith-json /tmp/oi725
//
// The text of each hadith is al-Nawawi's, from Sunnah.com (as packaged in hadith-json). Only hadiths whose words are all
// found in the books al-Nawawi names are kept: each clause of the hadith (between punctuation marks), ignoring
// diacritics, the spelling of hamza and alef, and formulas such as «صلى الله عليه وسلم», must appear in order in one
// hadith of one of those books, with at most 4 words of the book between two of its words. Hadiths attributed to books
// we do not hold (al-Daraqutni, al-Bayhaqi, Kitab al-Hujja), or whose wording in al-Nawawi differs from the books, are
// left out and listed. The books are only read here, never shipped.
//
// The explanation is Ibn Daqiq al-'Id's Sharh al-Arba'in al-Nawawiyya, from the OpenITI corpus (Shamela 11244, the
// edition of Mu'assasat al-Rayyan, 1424 AH); page and manuscript markers and footnote numbers are removed.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [hadithRoot, openitiRoot] = process.argv.slice(2)
if (!hadithRoot || !openitiRoot) {
  console.error('usage: node scripts/build-hadith.mjs <hadith-json checkout> <OpenITI 0725AH checkout>')
  process.exit(1)
}

/** What al-Nawawi says of each hadith: the books it is in (only books we hold are checked). */
const SOURCES = {
  1: 'البخاري ومسلم', 2: 'مسلم', 3: 'البخاري ومسلم', 4: 'البخاري ومسلم', 5: 'البخاري ومسلم', 6: 'البخاري ومسلم',
  7: 'مسلم', 8: 'البخاري ومسلم', 9: 'البخاري ومسلم', 10: 'مسلم', 11: 'الترمذي والنسائي', 12: 'الترمذي',
  13: 'البخاري ومسلم', 14: 'البخاري ومسلم', 15: 'البخاري ومسلم', 16: 'البخاري', 17: 'مسلم', 18: 'الترمذي',
  19: 'الترمذي', 20: 'البخاري', 21: 'مسلم', 22: 'مسلم', 23: 'مسلم', 24: 'مسلم', 25: 'مسلم', 26: 'البخاري ومسلم',
  27: 'مسلم وأحمد والدارمي', 28: 'أبو داود والترمذي', 29: 'الترمذي', 30: 'الدارقطني', 31: 'ابن ماجه',
  32: 'ابن ماجه والدارقطني', 33: 'البيهقي', 34: 'مسلم', 35: 'مسلم', 36: 'مسلم', 37: 'البخاري ومسلم', 38: 'البخاري',
  39: 'ابن ماجه والبيهقي', 40: 'البخاري', 41: 'كتاب الحجة', 42: 'الترمذي',
}
const FILES = {
  البخاري: 'the_9_books/bukhari',
  مسلم: 'the_9_books/muslim',
  'أبو داود': 'the_9_books/abudawud',
  الترمذي: 'the_9_books/tirmidhi',
  النسائي: 'the_9_books/nasai',
  'ابن ماجه': 'the_9_books/ibnmajah',
  أحمد: 'the_9_books/ahmed',
  الدارمي: 'the_9_books/darimi',
}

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
export const tokens = (s) =>
  ` ${bare(s)} `.replace(FORMULA, ' ').replace(FORMULA, ' ').trim().split(' ').filter(Boolean)

const GAP = 4
/** Whether all words of `clause` appear in order in `book`, at most GAP words apart. */
export function within(clause, book) {
  for (let s = 0; s < book.length; s++) {
    if (book[s] !== clause[0]) continue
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

const books = Object.fromEntries(
  Object.entries(FILES).map(([name, f]) => [
    name,
    JSON.parse(readFileSync(join(hadithRoot, 'db/by_book', `${f}.json`), 'utf8')).hadiths.map((h) => tokens(h.arabic)),
  ]),
)

/** The hadith as al-Nawawi gives it, tidied: from the narrator to the end of the quoted words. */
function cleanText(t) {
  return t
    .replace(/[\u202a-\u202e]/g, '')
    .replace(/و سلم/g, 'وسلم')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n\s*\n+/g, '\n')
    .replace(/[\s.،,]+$/, '')
    .replace(/ {2,}/g, ' ')
    .trim()
}

// The explanation, split at the numbered headings of the book.
const dir = join(openitiRoot, 'data/0702IbnDaqiqCidQushayri/0702IbnDaqiqCidQushayri.SharhArbacinaNawawiyya')
const file = readdirSync(dir).find((f) => f.endsWith('-ara1'))
const lines = readFileSync(join(dir, file), 'utf8').split('\n')
const sections = {}
let current = null
let pendingTitle = null
for (const line of lines) {
  const head = line.match(/^### \| (.*)$/)
  if (head) {
    const num = head[1].match(/^(\d+) -$/)
    if (num) {
      current = { n: Number(num[1]), title: pendingTitle, paras: [] }
      sections[current.n] = current
      pendingTitle = null
    } else if (current && current.n === 1 && !current.title) {
      current.title = head[1].trim()
    } else {
      pendingTitle = head[1].trim()
    }
    continue
  }
  if (!current) continue
  const text = line
    .replace(/PageV\d+P\d+/g, '')
    .replace(/\bms\d+\b/g, '')
    .replace(/(\S)\d{1,2}(?=[\s.،:"]|$)/g, '$1')
    .replace(/\s\d{1,2}(?=[\s.،]|$)/g, '')
  if (line.startsWith('# ')) current.paras.push(text.slice(2).trim())
  else if (line.startsWith('~~') && current.paras.length) current.paras[current.paras.length - 1] += ' ' + text.slice(2).trim()
}
for (const s of Object.values(sections)) {
  s.paras = s.paras.map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p && p !== '#')
  // The section opens with the hadith itself; the explanation starts after the paragraph naming its books.
  const end = s.paras.slice(0, 6).findIndex((p) => /رواه|حديث حسن|متفق عليه/.test(p))
  s.sharh = s.paras.slice(end >= 0 ? end + 1 : 1)
}

const nawawi = JSON.parse(readFileSync(join(hadithRoot, 'db/by_book/forties/nawawi40.json'), 'utf8')).hadiths
const out = []
const left = []
for (const h of nawawi) {
  const n = h.idInBook
  const names = SOURCES[n].split(/ و(?=[اأمل])/)
  const held = names.filter((x) => books[x])
  // al-Nawawi's own line after the hadith (where the packaged text kept it) is not part of it.
  const cut = h.arabic.search(/\n[\s،,]*(رَوَاهُ|حَدِيثٌ حَسَنٌ|حديث حسن|في "صحيحيهما"|بهذا اللفظ)/)
  const t = cut > 0 ? h.arabic.slice(0, cut) : h.arabic
  const a = t.indexOf('"')
  const quoted = a >= 0 ? t.slice(a + 1) : t.slice(t.indexOf(':') + 1)
  const clauses = quoted
    .split(/[.،:؛?!"\n]/)
    .map(tokens)
    .filter((c) => c.length >= 2)
  const missing = held.length
    ? clauses.filter((c) => !held.some((name) => books[name].some((b) => within(c, b))))
    : clauses
  const sec = sections[n]
  if (!held.length || missing.length || !sec?.sharh.length) {
    left.push(`${n}: ${!held.length ? `only in ${SOURCES[n]}` : missing.length ? `not found: «${missing[0].join(' ')}»` : 'no explanation'}`)
    continue
  }
  out.push({ n, title: sec.title, text: cleanText(t), source: `رواه ${SOURCES[n]}`, sharh: sec.sharh })
}

writeFileSync(
  new URL('../public/data/hadith.json', import.meta.url),
  JSON.stringify({
    book: 'الأربعون النووية',
    sharh: 'شرح الأربعين النووية – ابن دقيق العيد',
    hadiths: out,
  }),
)
console.log(`kept ${out.length} hadiths: ${out.map((h) => h.n).join(', ')}`)
console.log(`left out ${left.length}:\n  ${left.join('\n  ')}`)
