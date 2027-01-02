import list from '../data/reciters.json'
import { createStore } from './store'
import { t } from './i18n'

export type ReciterGroup = 'murattal' | 'mujawwad' | 'hadr' | 'muallim' | 'makki' | 'madani' | 'mutarjam'

export interface Reciter {
  id: string
  name: string
  folder: string
  note?: string
  groups: ReciterGroup[]
}

export const RECITERS: Reciter[] = list as Reciter[]

/** The kinds of recitation, in the order they are offered. A reciter can be in more than one. */
export const GROUPS: [ReciterGroup, string][] = [
  ['murattal', t('مرتّل')],
  ['mujawwad', t('مجوّد')],
  ['hadr', t('حدر')],
  ['muallim', t('تعليمي')],
  ['makki', t('الحرم المكي')],
  ['madani', t('الحرم النبوي')],
  ['mutarjam', t('مترجم')],
]

export function reciterById(id: string): Reciter {
  return RECITERS.find((r) => r.id === id) ?? RECITERS[0]
}

/** Reciters marked with a star, shown first. */
export const favoriteReciters = createStore<string[]>('lawh:reciter-favorites', [])

export function toggleFavorite(id: string) {
  favoriteReciters.set((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
}

const pad = (n: number) => String(n).padStart(3, '0')

/** EveryAyah serves one MP3 per ayah: /data/<folder>/<sss><aaa>.mp3 */
export function ayahUrl(reciter: Reciter, surah: number, ayah: number): string {
  return `https://everyayah.com/data/${reciter.folder}/${pad(surah)}${pad(ayah)}.mp3`
}
