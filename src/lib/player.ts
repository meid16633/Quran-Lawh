import { cachedUrl } from './audioCache'
import type { Quran } from './quran'
import { type Position, type Range, nextPosition, startAt } from './queue'
import { ayahUrl, reciterById } from './reciters'
import { createMemoryStore, createStore } from './store'
import { t } from './i18n'

export type Until = 'page' | 'surah' | 'juz' | 'end'

export interface PlayerSettings {
  reciter: string
  speed: number
  /** Times each ayah is played; 0 = forever. */
  ayahRepeat: number
  /** Times the whole range is played; 0 = forever. */
  rangeRepeat: number
  /** Silence after each ayah, in seconds, to repeat after the reciter. */
  gap: number
  until: Until
  /** Turn pages and highlight the ayah being recited. */
  follow: boolean
}

export const playerSettings = createStore<PlayerSettings>('lawh:player', {
  reciter: 'alafasy',
  speed: 1,
  ayahRepeat: 1,
  rangeRepeat: 1,
  gap: 0,
  until: 'end',
  follow: true,
})

export type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'waiting' | 'error'

export interface PlayerState {
  status: Status
  pos: Position | null
  range: Range | null
  /** The item of the playlist now playing, when the playlist is playing. */
  list: number | null
}

export const playerState = createMemoryStore<PlayerState>({ status: 'idle', pos: null, range: null, list: null })

/** A whole surah with a chosen reciter; the playlist plays them one after another. */
export interface PlaylistItem {
  /** Surah index, 0-based. */
  surah: number
  reciter: string
}

export const playlist = createStore<PlaylistItem[]>('lawh:playlist', [])

/** The last ayah of the range playback should stop at, starting from ayah `i`. */
export function rangeEnd(q: Quran, i: number, until: Until): number {
  if (until === 'page') return q.pageRange(q.pageOf(i))[1] - 1
  if (until === 'surah') {
    const s = q.surahOf(i)
    return q.surahStarts[s] + q.surahs[s].ayahs - 1
  }
  if (until === 'juz') {
    const j = q.juzOf(i)
    return j < 30 ? q.juzStart(j + 1) - 1 : q.text.length - 1
  }
  return q.text.length - 1
}

class Player {
  private audio: HTMLAudioElement | null = null
  private preload: HTMLAudioElement | null = null
  private quran: Quran | null = null
  private gapTimer: ReturnType<typeof setTimeout> | null = null
  /** The EveryAyah URL now loaded, and the local copy's object URL when it was downloaded. */
  private loadedUrl: string | null = null
  private objectUrl: string | null = null
  private loadToken = 0
  /** Play the range once, with no repeats and no pause after each ayah (to compare with a recording). */
  private once = false
  /** The reciter of the playlist item now playing, instead of the chosen one. */
  private listReciter: string | null = null

  private get state() {
    return playerState.get()
  }

  private set(patch: Partial<PlayerState>) {
    playerState.set((s) => ({ ...s, ...patch }))
  }

  private element(): HTMLAudioElement {
    if (!this.audio) {
      const a = new Audio()
      a.preload = 'auto'
      a.addEventListener('playing', () => this.set({ status: 'playing' }))
      a.addEventListener('waiting', () => this.set({ status: 'loading' }))
      a.addEventListener('ended', () => this.advance())
      a.addEventListener('error', () => {
        if (this.state.status !== 'idle') this.set({ status: 'error' })
      })
      this.audio = a
      this.preload = new Audio()
      this.preload.preload = 'auto'
      this.setupMediaSession()
    }
    return this.audio
  }

  /** Start playing from ayah `from`. The end of the range comes from the "until" setting unless given. */
  play(quran: Quran, from: number, to?: number, { once = false } = {}) {
    this.quran = quran
    this.once = once
    this.listReciter = null
    const until = to ?? rangeEnd(quran, from, playerSettings.get().until)
    this.clearGap()
    this.set({ range: { from, to: Math.max(from, until) }, list: null })
    this.load(startAt(from, quran))
  }

  /** Play the playlist from item `k`: each surah whole, with its own reciter, then the next. */
  playList(quran: Quran, k = 0) {
    const item = playlist.get()[k]
    if (!item) return
    this.quran = quran
    this.once = false
    this.listReciter = item.reciter
    const from = quran.surahStarts[item.surah]
    this.clearGap()
    this.set({ range: { from, to: from + quran.surahs[item.surah].ayahs - 1 }, list: k })
    // The same file may be loaded under another reciter, so load it afresh.
    this.loadedUrl = null
    this.load(startAt(from, quran))
  }

  /** The reciter heard now. */
  currentReciter() {
    return reciterById(this.listReciter ?? playerSettings.get().reciter)
  }

  toggle() {
    const a = this.audio
    if (!a || !this.state.pos) return
    if (this.state.status === 'paused' || this.state.status === 'error') {
      if (this.state.status === 'error') {
        this.loadedUrl = null
        this.load(this.state.pos)
      }
      else void a.play().catch(() => this.set({ status: 'error' }))
      this.set({ status: 'playing' })
    } else {
      this.clearGap()
      a.pause()
      this.set({ status: 'paused' })
    }
  }

  stop() {
    this.clearGap()
    this.audio?.pause()
    this.listReciter = null
    this.set({ status: 'idle', pos: null, range: null, list: null })
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'
  }

  /** Jump to the next or previous ayah within the mushaf, keeping the range end. */
  skip(delta: 1 | -1) {
    const { pos, range } = this.state
    if (!pos || !range || !this.quran) return
    const i = Math.min(Math.max(pos.i + delta, 0), this.quran.text.length - 1)
    this.clearGap()
    this.set({ range: { from: Math.min(range.from, i), to: Math.max(range.to, i) } })
    this.load(startAt(i, this.quran, pos.rangePass))
  }

  /** Apply a changed speed right away. */
  refreshSettings() {
    if (this.audio) this.audio.playbackRate = playerSettings.get().speed
  }

  private url(pos: Position): string {
    const q = this.quran!
    const reciter = this.currentReciter()
    if (pos.basmala) return ayahUrl(reciter, 1, 1)
    return ayahUrl(reciter, q.surahOf(pos.i) + 1, q.ayahNo(pos.i))
  }

  private load(pos: Position) {
    const a = this.element()
    this.set({ pos, status: 'loading' })
    const url = this.url(pos)
    const token = ++this.loadToken
    const start = (src: string | null) => {
      if (token !== this.loadToken) return // a newer load replaced this one
      // Repeating the same ayah rewinds instead of loading the file again.
      if (src === null) a.currentTime = 0
      else a.src = src
      a.defaultPlaybackRate = a.playbackRate = playerSettings.get().speed
      void a.play().catch((e: DOMException) => {
        // Autoplay refused (no user gesture) leaves the player paused rather than broken.
        this.set({ status: e.name === 'NotAllowedError' ? 'paused' : 'error' })
      })
    }
    if (url === this.loadedUrl) {
      start(null)
    } else {
      // Use the downloaded copy when there is one, otherwise stream.
      void cachedUrl(url).then((local) => {
        if (token !== this.loadToken) {
          if (local) URL.revokeObjectURL(local)
          return
        }
        if (this.objectUrl) URL.revokeObjectURL(this.objectUrl)
        this.objectUrl = local
        this.loadedUrl = url
        start(local ?? url)
      })
    }
    this.updateMediaSession(pos)
    const next = this.peek(pos)
    if (next && this.preload) {
      const nextUrl = this.url(next)
      if (nextUrl !== url) {
        this.preload.src = nextUrl
        this.preload.load()
      }
    }
  }

  private peek(pos: Position): Position | null {
    const { range } = this.state
    if (!range || !this.quran) return null
    const s = playerSettings.get()
    const repeats = this.once ? { ayah: 1, range: 1 } : { ayah: s.ayahRepeat, range: s.rangeRepeat }
    return nextPosition(pos, range, repeats, this.quran)
  }

  private advance() {
    const { pos } = this.state
    if (!pos) return
    const next = this.peek(pos)
    if (!next) {
      const k = this.state.list
      if (k !== null && this.quran && k + 1 < playlist.get().length) this.playList(this.quran, k + 1)
      else this.stop()
      return
    }
    const gap = pos.basmala || this.once ? 0 : playerSettings.get().gap
    if (gap > 0) {
      this.set({ status: 'waiting' })
      this.gapTimer = setTimeout(() => this.load(next), gap * 1000)
    } else {
      this.load(next)
    }
  }

  private clearGap() {
    if (this.gapTimer) clearTimeout(this.gapTimer)
    this.gapTimer = null
  }

  private setupMediaSession() {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => this.toggle())
    ms.setActionHandler('pause', () => this.toggle())
    ms.setActionHandler('stop', () => this.stop())
    ms.setActionHandler('nexttrack', () => this.skip(1))
    ms.setActionHandler('previoustrack', () => this.skip(-1))
  }

  private updateMediaSession(pos: Position) {
    if (!('mediaSession' in navigator) || !this.quran || typeof MediaMetadata === 'undefined') return
    const q = this.quran
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t('{0} – آية {1}', q.surahs[q.surahOf(pos.i)].name, q.ayahNo(pos.i)),
      artist: this.currentReciter().name,
      album: t('لوح'),
    })
    navigator.mediaSession.playbackState = 'playing'
  }
}

export const player = new Player()
