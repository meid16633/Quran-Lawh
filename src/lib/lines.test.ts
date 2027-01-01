import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fitLine, lineWidth } from './fit'
import { Quran } from './quran'

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8'))
const q = new Quran(read('quran.json'), read('lines.json'))

describe('printed lines', () => {
  it('gives every page its lines, and every word exactly one place, in order', () => {
    let next: [number, number] = [0, 0]
    for (let p = 1; p <= 604; p++) {
      const lines = q.lines(p)
      expect(lines.length).toBe(p <= 2 ? 8 : 15)
      for (const l of lines) {
        expect(l).toBeDefined()
        if (l.kind !== 'text') continue
        for (const x of l.pieces) {
          expect([x.ayah, x.from]).toEqual(next)
          expect(x.to).toBeGreaterThan(x.from)
          next = x.end ? [x.ayah + 1, 0] : [x.ayah, x.to]
          if (x.end) expect(x.to).toBe(q.text[x.ayah].split(' ').length)
        }
      }
    }
    expect(next).toEqual([6236, 0])
  })

  it('names every surah once, with a basmala except for al-Fatiha and at-Tawbah', () => {
    const names: number[] = []
    const basmalas: number[] = []
    for (let p = 1; p <= 604; p++)
      for (const l of q.lines(p)) {
        if (l.kind === 'surah') names.push(l.surah)
        if (l.kind === 'basmala') basmalas.push(l.surah)
      }
    expect(names).toEqual(Array.from({ length: 114 }, (_, k) => k))
    expect(basmalas).toEqual(names.filter((s) => s !== 0 && s !== 8))
  })
})

describe('filling a line', () => {
  it('always fills it exactly', () => {
    for (const [w, g] of [[16, 11], [12, 6], [19, 12], [22, 13], [13, 4]]) {
      const target = lineWidth([{ width: w, gaps: g }])
      const f = fitLine(w, g, target)
      expect((w + f.spacing * g) * f.scale).toBeCloseTo(target, 6)
      expect(f.scale).toBeGreaterThanOrEqual(0.899)
      expect(f.scale).toBeLessThanOrEqual(1.071)
      expect(f.spacing).toBeGreaterThanOrEqual(-0.1001)
    }
  })
})
