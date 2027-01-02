import { useSyncExternalStore } from 'react'

/** A value persisted in localStorage. Storage can be unavailable (private mode), so every access is guarded. */
export interface Store<T> {
  get(): T
  set(value: T | ((prev: T) => T)): void
  subscribe(listener: () => void): () => void
}

const loaders = new Map<string, (stored: unknown) => void>()
const savedListeners = new Set<(key: string) => void>()

/** Called with the key of every value the user changes (not for values put in place by applyStored). */
export function onSaved(listener: (key: string) => void): () => void {
  savedListeners.add(listener)
  return () => savedListeners.delete(listener)
}

/** Replaces a stored value with one from elsewhere (the user's online copy), on the device and in the running app. */
export function applyStored(key: string, stored: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(stored))
  } catch {
    // still shown in this session
  }
  loaders.get(key)?.(stored)
}

export function createStore<T>(key: string, initial: T): Store<T> {
  let value = initial
  const load = (parsed: unknown) => {
    value = isRecord(initial) && isRecord(parsed) ? { ...initial, ...parsed } : (parsed as T)
  }
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) load(JSON.parse(raw))
  } catch {
    // keep the default
  }
  const listeners = new Set<() => void>()
  loaders.set(key, (stored) => {
    load(stored)
    listeners.forEach((l) => l())
  })
  return {
    get: () => value,
    set(next) {
      value = typeof next === 'function' ? (next as (prev: T) => T)(value) : next
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // not persisted, still kept in memory for this session
      }
      listeners.forEach((l) => l())
      savedListeners.forEach((l) => l(key))
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** Same interface as createStore, kept in memory only. */
export function createMemoryStore<T>(initial: T): Store<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next) {
      value = typeof next === 'function' ? (next as (prev: T) => T)(value) : next
      listeners.forEach((l) => l())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

export type Theme = 'auto' | 'light' | 'sepia' | 'dark'

export interface Settings {
  theme: Theme
  /** Days added to the Umm al-Qura Hijri date (-2 to 2). */
  hijriOffset?: number
}

export interface Bookmark {
  /** Ayah index */
  i: number
  at: number
}

export interface LastRead {
  page: number
  at: number
}

export type HifzMode = 'off' | 'hide' | 'first'

export interface ReaderPrefs {
  hifz: HifzMode
  /** Mode to return to when memorization is switched back on. */
  lastHifz: Exclude<HifzMode, 'off'>
  showMistakes: boolean
  /** Pages with the lines of the printed mushaf, instead of larger flowing text. */
  printed: boolean
  /** Colour the tajweed rules in the mushaf. */
  tajweed: boolean
  /** The colour guide was shown once, when tajweed colours were first switched on. */
  tajweedGuideSeen: boolean
  /** The reader was told once that a tap shows the hidden bars. */
  tapHintSeen: boolean
  /** Size of the Quran text from the side slider: 1 is the whole printed page on screen, up to 2 for larger text. */
  scale: number
  /** Pages one under the other, read by scrolling down, instead of turned sideways one at a time. */
  scroll: boolean
}

export const readerPrefs = createStore<ReaderPrefs>('lawh:reader', {
  hifz: 'off',
  lastHifz: 'hide',
  showMistakes: true,
  printed: true,
  tajweed: false,
  tajweedGuideSeen: false,
  tapHintSeen: false,
  scale: 1,
  scroll: false,
})

export const settings = createStore<Settings>('lawh:settings', { theme: 'auto' })
export const bookmarks = createStore<Bookmark[]>('lawh:bookmarks', [])
export const lastRead = createStore<LastRead | null>('lawh:last-read', null)

export function toggleBookmark(i: number) {
  bookmarks.set((list) =>
    list.some((b) => b.i === i) ? list.filter((b) => b.i !== i) : [{ i, at: Date.now() }, ...list],
  )
}

/** The page the reader came from by a far jump (the index, a search), offered as a way back; kept for this visit. */
export const returnTrail = createMemoryStore<{ page: number; turns: number } | null>(null)
