import { Capacitor } from '@capacitor/core'
import { createMemoryStore } from './store'

/**
 * The Android app is installed from a file, so nothing updates it by itself. It asks GitHub for the number of the
 * newest build (written in the release notes by CI) and offers the download when that is newer than its own.
 */
const RELEASE = 'https://api.github.com/repos/meid16633/Quran-Lawh/releases/tags/android-latest'
export const APK_URL = 'https://github.com/meid16633/Quran-Lawh/releases/download/android-latest/lawh.apk'

const SEEN = 'lawh-update'
const DAY = 86_400_000

/** Build number of the update on offer, or null. */
export const updateOffer = createMemoryStore<number | null>(null)

export function buildOf(release: unknown): number | null {
  const body = (release as { body?: unknown } | null)?.body
  const found = typeof body === 'string' ? body.match(/^build: (\d+)\s*$/m) : null
  return found ? Number(found[1]) : null
}

/** «لاحقًا» hides an update for a day; the next build is offered at once. */
export function shouldOffer(installed: number, latest: number | null, later: { build: number; at: number } | null, now: number): boolean {
  if (latest === null || !(latest > installed)) return false
  return !later || later.build !== latest || now - later.at > DAY
}

export async function checkForUpdate(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return
  try {
    const { App } = await import('@capacitor/app')
    const installed = Number((await App.getInfo()).build)
    const res = await fetch(RELEASE, { headers: { Accept: 'application/vnd.github+json' } })
    if (!res.ok) return
    const latest = buildOf(await res.json())
    let later = null
    try {
      later = JSON.parse(localStorage.getItem(SEEN) ?? 'null')
    } catch {
      // ask again
    }
    updateOffer.set(shouldOffer(installed, latest, later, Date.now()) ? latest : null)
  } catch {
    // offline: try again next time the app is opened
  }
}

export function updateLater() {
  const build = updateOffer.get()
  if (build !== null) localStorage.setItem(SEEN, JSON.stringify({ build, at: Date.now() }))
  updateOffer.set(null)
}
