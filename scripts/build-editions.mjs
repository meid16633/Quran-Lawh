// Builds public/content/editions/: the other riwayat of the Quran, read in their own mushaf pages.
//
// Each is the official King Fahd Glorious Qur'an Printing Complex release (https://qurancomplex.gov.sa/en/techquran/dev/),
// with its font, as mirrored in https://github.com/thetruetruth/quran-data-kfgqpc, pinned to the same commit as the Hafs
// text (scripts/build-data.mjs):
//
//   git clone --filter=blob:none --no-checkout https://github.com/thetruetruth/quran-data-kfgqpc /tmp/kfgqpc
//   git -C /tmp/kfgqpc checkout 281dbbe8eed1370daa5a023b6cd81655cbfd6473 -- warsh qaloon doori soosi bazzi qumbul shouba
//   npm install --no-save quran-meta@7.0.0
//   node scripts/build-editions.mjs /tmp/kfgqpc
//
// The KFGQPC terms let the texts and fonts be used, copied and distributed free of charge, but not sold or modified: the
// verse text is copied as published (only the trailing ayah number is removed, the app adds it) and the fonts are copied
// byte for byte. Page and juz numbers are the release's own. As a check, the number of ayahs of every surah is compared
// with quran-meta (MIT), an independent table of each riwaya's counting, and the build stops at any difference not
// listed below. The ayah numbers at the end of each verse must run 1, 2, 3... in every surah.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

export const COMMIT = '281dbbe8eed1370daa5a023b6cd81655cbfd6473'

/** [id, folder, data file, font file, quran-meta riwaya, name] */
export const EDITIONS = [
  ['warsh', 'warsh', 'warshData_v10.json', 'warsh.10.woff2', 'warsh', 'ورش عن نافع', 10],
  ['qaloon', 'qaloon', 'QaloonData_v10.json', 'qaloon.10.woff2', 'qalun', 'قالون عن نافع', 10],
  ['doori', 'doori', 'DooriData_v09.json', 'doori.9.woff2', 'douri', 'الدوري عن أبي عمرو', 9],
  ['soosi', 'soosi', 'SoosiData09.json', 'soosi.9.woff2', 'sousi', 'السوسي عن أبي عمرو', 9],
  ['bazzi', 'bazzi', 'BazziData_v07.json', 'bazzi.7.woff2', 'bazzi', 'البزي عن ابن كثير', 7],
  ['qumbul', 'qumbul', 'QumbulData_v07.json', 'qumbul.7.woff2', 'qunbul', 'قنبل عن ابن كثير', 7],
  ['shouba', 'shouba', 'ShoubaData08.json', 'shouba.8.woff2', 'shuba', 'شعبة عن عاصم', 8],
]

// Where quran-meta's table and the KFGQPC release disagree, and the release is right: al-Jinn has 28 ayahs in the
// Makki counting (total 6220), which quran-meta gives as 29 (total 6221).
const KNOWN = { bazzi: { 72: 28 }, qumbul: { 72: 28 } }

const root = process.argv[2]
if (!root) {
  console.error('usage: node scripts/build-editions.mjs <path to quran-data-kfgqpc checkout>')
  process.exit(1)
}
const fail = (msg) => {
  console.error(msg)
  process.exit(1)
}
const out = new URL('../public/content/editions/', import.meta.url).pathname
mkdirSync(out, { recursive: true })
const DIGITS = '٠١٢٣٤٥٦٧٨٩'
const arabic = (n) => String(n).replace(/\d/g, (d) => DIGITS[d])

const list = []
for (const [id, folder, file, font, riwaya, name, version] of EDITIONS) {
  const rows = JSON.parse(readFileSync(join(root, folder, 'data', file), 'utf8').replace(/^\uFEFF/, ''))
  const meta = await import(`quran-meta/${riwaya}`)
  const surahs = []
  const text = []
  const pages = []
  const juz = []
  let surah = 0
  let ayah = 0
  rows.forEach((r, i) => {
    if (r.id !== i + 1) fail(`${id}: row ${i + 1} out of order`)
    if (r.sura_no !== surah) {
      if (r.sura_no !== surah + 1) fail(`${id}: surah ${r.sura_no} follows ${surah}`)
      surah = r.sura_no
      ayah = 0
      surahs.push({ name: r.sura_name_ar.trim(), tname: r.sura_name_en, meccan: Boolean(meta.SurahList[surah][5]), ayahs: 0 })
    }
    if (r.aya_no !== ++ayah) fail(`${id}: ${surah}:${ayah} numbered ${r.aya_no}`)
    surahs[surah - 1].ayahs++
    const t = r.aya_text.trim()
    const m = t.match(/\u00A0?\s?([٠-٩]+)$/)
    if (!m || m[1] !== arabic(ayah)) fail(`${id}: ${surah}:${ayah} does not end with its number`)
    text.push(t.slice(0, m.index).trim())
    const page = Number(String(r.page).split(/[-–]/)[0])
    if (page !== pages.length && page !== pages.length + 1) fail(`${id}: page ${page} after page ${pages.length}`)
    if (page === pages.length + 1) pages.push(i)
    if (r.jozz !== juz.length && r.jozz !== juz.length + 1) fail(`${id}: juz ${r.jozz} after juz ${juz.length}`)
    if (r.jozz === juz.length + 1) juz.push(i)
  })
  if (surahs.length !== 114 || pages.length !== 604 || juz.length !== 30) fail(`${id}: ${surahs.length} surahs, ${pages.length} pages, ${juz.length} juz`)
  surahs.forEach((s, k) => {
    const expected = KNOWN[id]?.[k + 1] ?? meta.SurahList[k + 1][1]
    if (s.ayahs !== expected) fail(`${id}: surah ${k + 1} has ${s.ayahs} ayahs, quran-meta says ${expected}`)
  })
  // The basmala: al-Fatiha's first ayah where it is counted (as in Hafs), otherwise as written in an-Naml 30.
  const naml = text[surahs.slice(0, 26).reduce((n, s) => n + s.ayahs, 0) + 29]
  const basmala = /^بِسۡمِ|^بِسْمِ/.test(text[0]) ? text[0] : naml.slice(naml.search(/بِسۡمِ|بِسْمِ/)).replace(/\s*\uFC1D$/, '').trim()
  if (!/^بِسۡمِ|^بِسْمِ/.test(basmala) || basmala.split(' ').length !== 4) fail(`${id}: no basmala found (${basmala})`)
  const data = {
    version: 1,
    id,
    name,
    source: { text: `KFGQPC ${name} v${version}, quran-data-kfgqpc@${COMMIT.slice(0, 7)}`, meta: 'KFGQPC' },
    basmala,
    basmalaCounted: basmala === text[0],
    surahs,
    text,
    plain: [],
    pages,
    juz,
    hizbQuarters: [0],
    sajdas: [],
  }
  const json = JSON.stringify(data)
  writeFileSync(join(out, `${id}.json`), json)
  copyFileSync(join(root, folder, 'font', font), join(out, `${id}.woff2`))
  const sha = createHash('sha256').update(text.join('\n')).digest('hex')
  list.push({ id, name, ayahs: text.length, sha256: sha, kb: Math.round(json.length / 1024) })
  console.log(`${id}: ${text.length} ayahs, ${Math.round(json.length / 1024)} KB, text sha256 ${sha}`)
}
writeFileSync(join(out, 'index.json'), JSON.stringify(list, null, 1))
