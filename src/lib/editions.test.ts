import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EDITIONS } from './editions'
import { Quran, type QuranData } from './quran'

// Checksums of each riwaya's verse text as published by the King Fahd Complex (scripts/build-editions.mjs): any change
// to a single letter or mark fails here.
const SHA256: Record<string, [number, string]> = {
  warsh: [6214, 'ecc3b0a90e1c763d64aa696aeb6d01bb5767e36bfc9bf820e4876b52ec52e8f8'],
  qaloon: [6214, '98ee6b84213cb33a5ad204a992f101d894687447f66d0977d7b393e1da70070e'],
  doori: [6217, '2b6a34df98c82688b13691c503261ce9e2da14226df62e611608e6ea86244b03'],
  soosi: [6217, 'ee7eb0afcbd946137cdd42b8991d085cc0c19d3ff0b5c93b0358fd534acd8395'],
  bazzi: [6220, '4dac6672629af9be0798ab32ad58bf16402b76829cfa46387c9332955cad66c0'],
  qumbul: [6220, '12b5cf2765bb811aca79d03f0356e1153c590e410fb881778bd7fbce20cefc36'],
  shouba: [6236, '15c938b47123f4e3bed0b14f4dd40df235a358fa71f0f9a0d19063944f91206b'],
}

const load = (id: string) =>
  JSON.parse(readFileSync(new URL(`../../public/content/editions/${id}.json`, import.meta.url), 'utf8')) as QuranData

describe('other riwayat', () => {
  it('lists every riwaya that was built', () => {
    expect(EDITIONS.map((e) => e.id).sort()).toEqual(Object.keys(SHA256).sort())
  })

  for (const [id, [count, sha]] of Object.entries(SHA256)) {
    it(`keeps the text of ${id} unchanged`, () => {
      const data = load(id)
      expect(data.text).toHaveLength(count)
      expect(createHash('sha256').update(data.text.join('\n')).digest('hex')).toBe(sha)
    })

    it(`lays out ${id} in 604 pages and 30 juz`, () => {
      const q = new Quran(load(id))
      expect(q.pageCount).toBe(604)
      expect(q.surahs).toHaveLength(114)
      expect(q.surahs.reduce((n, s) => n + s.ayahs, 0)).toBe(count)
      expect(q.juzOf(q.text.length - 1)).toBe(30)
      expect(q.basmala.split(' ')).toHaveLength(4)
    })
  }

  it('writes the basmala above al-Fatiha only where it is not its first ayah', () => {
    expect(new Quran(load('warsh')).basmalaCounted).toBe(false)
    expect(new Quran(load('shouba')).basmalaCounted).toBe(true)
  })
})
