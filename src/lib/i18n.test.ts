import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN } from '../i18n/en'
import { t } from './i18n'

const root = new URL('..', import.meta.url).pathname
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return sources(p)
    return /\.tsx?$/.test(f) && !f.includes('.test.') ? [p] : []
  })
}

/** Every string the code passes to t(). */
const keys = new Set(
  sources(root).flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) =>
      m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\'),
    ),
  ),
)

describe('interface languages', () => {
  it('shows Arabic by default, filling in the values', () => {
    expect(t('صفحة {0}', 5)).toBe('صفحة 5')
  })

  it('has an English string for every Arabic one', () => {
    expect([...keys].filter((k) => !(k in EN))).toEqual([])
  })

  it('keeps the same placeholders in English', () => {
    const ph = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join()
    expect([...keys].filter((k) => k in EN && ph(k) !== ph(EN[k]))).toEqual([])
  })

  it('carries no Arabic letters in English, but for letters shown as letters', () => {
    const arabic = Object.entries(EN).filter(([, v]) => /[\u0600-\u06FF]/.test(v))
    expect(arabic.map(([, v]) => v).every((v) => /ق ط ب ج د|البقرة ٢٥٥|ﷺ/.test(v))).toBe(true)
  })
})
