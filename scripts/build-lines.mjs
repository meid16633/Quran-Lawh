// Builds public/data/lines.json: where the lines of the Madinah mushaf (1441H print, 15 lines a page) break, as word
// positions in the text of public/data/quran.json. Only positions are taken from the sources, never text.
//
//   npm pack quran-qcf4@1.1.0 quran-madina-html@2.2.2     (unpack each into <dir>/<name>)
//   git clone --filter=blob:none --no-checkout https://github.com/thetruetruth/quran-data-kfgqpc <dir>/kfgqpc
//   git -C <dir>/kfgqpc checkout 281dbbe8eed1370daa5a023b6cd81655cbfd6473 -- hafs
//   node scripts/build-lines.mjs <dir>
//
// The breaks come from quran-qcf4 (JSON data MIT). The build fails unless
//   - every ayah starts and ends on the page and lines given by the King Fahd Complex release our text comes from, and
//   - every single word is on the same line in the separately made layout of quran-madina-html (1441H).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) {
  console.error('usage: node scripts/build-lines.mjs <folder with the sources>')
  process.exit(1)
}
const json = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'))
const root = new URL('..', import.meta.url).pathname
const quran = json(root, 'public/data/quran.json')
const qcf = join(dir, 'quran-qcf4/package')
const verses = json(qcf, 'verses.json')
const official = json(dir, 'kfgqpc/hafs/data/hafsData_v18.json')
const problems = []

const starts = []
quran.surahs.reduce((at, s) => (starts.push(at), at + s.ayahs), 0)

// The first source counts the sajda sign as a word, and writes three words in two parts that ours writes as one.
const SAJDA = new Set(quran.sajdas)
const SPLIT = { '15:7': 1, '27:20': 4, '36:22': 1 }

// Per ayah: [first line, index of the first word of each further line...].
const ayahs = []
quran.surahs.forEach((s, si) => {
  for (let n = 1; n <= s.ayahs; n++) {
    const i = starts[si] + n - 1
    const key = `${si + 1}:${n}`
    const { page, lines } = verses[key]
    const count = quran.text[i].split(' ').length
    // Words of theirs before a position that ours does not have.
    const extra = (w) => (key in SPLIT && w > SPLIT[key] ? 1 : 0)
    // The source counts the ayah number as a last word; it stays on the line of the word before it.
    if (lines.at(-1).word_end !== count + 1 + (SAJDA.has(i) ? 1 : 0) + (key in SPLIT ? 1 : 0)) problems.push(`${key}: ${lines.at(-1).word_end - 1} words, ours has ${count}`)
    lines.forEach((l, k) => {
      if (k && (l.line !== lines[k - 1].line + 1 || l.word_start !== lines[k - 1].word_end + 1)) problems.push(`${key}: gap`)
    })
    if (lines.at(-1).word_start > count + extra(Infinity)) problems.push(`${key}: the number is alone on its line`)
    const o = official[i]
    if (Number(o.page) !== page || o.line_start !== lines[0].line || o.line_end !== lines.at(-1).line)
      problems.push(`${key}: not on the official lines`)
    ayahs.push([lines[0].line, ...lines.slice(1).map((l) => l.word_start - 1 - extra(l.word_start))])
  }
})

// Surah names and basmalas have lines of their own, sometimes at the foot of the page before the surah.
const heads = {}
for (let p = 1; p <= 604; p++) {
  const page = json(qcf, 'pages', `${String(p).padStart(3, '0')}.json`)
  const own = []
  for (const l of page.lines)
    for (const w of l.words) {
      if (w.type === 'surah_header') own.push([l.line, w.sura - 1, 0])
      if (w.type === 'bismillah') own.push([l.line, w.sura - 1, 1])
    }
  if (own.length) heads[p] = own
}

// Lines the print sets in the middle instead of filling (short last lines of some surahs); all of pages 1 and 2 are.
const centred = json(dir, 'quran-madina-html/package/assets/db/v2/Madina-1441H.json')
const middle = centred.lines.flatMap((page, p) =>
  p < 2 ? [] : page.flatMap((l, k) => (l.k === 'text' && l.w < centred.line_width - 0.01 ? [[p + 1, k + 1]] : [])),
)

// The second layout, word by word.
const letters = (t) =>
  t.replace(/[^\u0621-\u063A\u0641-\u064A\u0671]/g, '').replace(/[ٱأإآء]/g, '').replace(/ا/g, '').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
let compared = 0
const juzDir = join(dir, 'quran-madina-html/package/assets/db/v2/Madina-1441H')
const seen = new Set()
for (const f of readdirSync(juzDir).filter((f) => f.startsWith('juz-'))) {
  for (const [s, n, page, parts] of json(juzDir, f).d) {
    // That layout numbers ayahs with the basmala or surah name as the first one.
    const last = parts.at(-1).t.match(/۝([٠-٩]+)/)
    if (!last) continue
    const ayah = Number([...last[1]].map((d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).join(''))
    const i = starts[s] + ayah - 1
    if (!(s in starts) || seen.has(i)) {
      problems.push(`second layout: unexpected ayah ${s + 1}:${ayah} (${n})`)
      continue
    }
    seen.add(i)
    const ours = quran.text[i].split(' ')
    const [first, ...breaks] = ayahs[i]
    const lines = [0, ...breaks].map((from, k) => [first + k, ours.slice(from, breaks[k])])
    const theirs = parts.map((x) => [x.l, x.t.replace(/۝[٠-٩]+/, '').trim().split(/\s+/)])
    if (theirs.length !== lines.length) problems.push(`${s + 1}:${ayah}: ${lines.length} lines, second layout ${theirs.length}`)
    lines.forEach(([l, ws], k) => {
      const t = theirs[k]
      if (!t) return
      if (t[0] !== l || letters(t[1].join('')) !== letters(ws.join('')))
        problems.push(`${s + 1}:${ayah} line ${l}: «${ws.join(' ')}» / second layout line ${t[0]} «${t[1].join(' ')}»`)
      compared += ws.length
    })
    void page
  }
}
if (seen.size !== 6236) problems.push(`second layout covers ${seen.size} ayahs`)

// Every line of every page is used exactly once or more, with nothing missing.
for (let p = 1; p <= 604; p++) {
  const used = new Set((heads[p] ?? []).map(([l]) => l))
  const end = quran.pages[p] ?? 6236
  for (let i = quran.pages[p - 1]; i < end; i++) ayahs[i].forEach((_, k) => used.add(ayahs[i][0] + k))
  const count = p <= 2 ? 8 : 15
  for (let l = 1; l <= count; l++) if (!used.has(l)) problems.push(`page ${p}: line ${l} is empty`)
  if (Math.max(...used) > count) problems.push(`page ${p}: more than ${count} lines`)
}

if (problems.length) {
  console.error(problems.slice(0, 40).join('\n'))
  console.error(`${problems.length} problems`)
  process.exit(1)
}
const out = { source: 'Madinah mushaf 1441H; breaks from quran-qcf4 (MIT)', ayahs, heads, middle }
writeFileSync(join(root, 'public/data/lines.json'), JSON.stringify(out))
console.log(`${ayahs.length} ayahs, ${compared} words on the same lines in both layouts`)
