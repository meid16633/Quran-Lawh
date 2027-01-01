import { CloudError, type Session, cloudAvailable, deleteAccount, fetchCopy, refreshSession, signOutCloud, storeCopy, verifyCode } from './cloud'
import { applyStored, createMemoryStore, onSaved } from './store'

/** What the online copy holds. Reminders are left out: they depend on each device's permissions. */
const KEYS = [
  'lawh:wird-mark',
  'lawh:khatma',
  'lawh:khatmas',
  'lawh:memorized',
  'lawh:mistakes',
  'lawh:activity',
  'lawh:bookmarks',
  'lawh:notes',
  'lawh:last-read',
  'lawh:quiz',
  'lawh:badges',
  'lawh:settings',
  'lawh:reader',
  'lawh:player',
  'lawh:adhkar-fav',
  'lawh:reciter-favorites',
  'lawh:playlist',
  'lawh:study',
]
/** Things a user would miss: with any of these on the device, signing in asks before replacing them. */
const PRECIOUS = ['lawh:wird-mark', 'lawh:khatma', 'lawh:memorized', 'lawh:mistakes', 'lawh:bookmarks', 'lawh:notes']

export interface Entry {
  v: unknown
  /** When it was last changed (ms). */
  at: number
}
export type Copy = Record<string, Entry>

/**
 * Brings two copies together: of each item the one changed last wins. `take` is what this device must replace, and
 * `send` whether the online copy lacks something.
 */
export function merge(local: Copy, remote: Copy): { all: Copy; take: string[]; send: boolean } {
  const all: Copy = { ...remote }
  const take: string[] = []
  let send = false
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[key]
    const r = remote[key]
    if (l && (!r || l.at > r.at)) {
      all[key] = l
      send = true
    } else if (r && (!l || r.at > l.at)) take.push(key)
  }
  return { all, take, send }
}

export function isCopy(v: unknown): v is Copy {
  return (
    typeof v === 'object' && v !== null && !Array.isArray(v) &&
    Object.values(v).every((e) => typeof e === 'object' && e !== null && typeof (e as Entry).at === 'number' && 'v' in e)
  )
}

export function holdsSomething(copy: Copy): boolean {
  return PRECIOUS.some((k) => {
    const v = copy[k]?.v
    return v !== null && v !== undefined && (typeof v !== 'object' || Object.keys(v).length > 0)
  })
}

// Kept outside the "lawh:" keys, so that a backup file never contains the sign-in.
const ACCOUNT = 'lawh-account'

interface Saved {
  session: Session
  /** When each item was last changed on this device. */
  times: Record<string, number>
  syncedAt: number | null
}

export interface AccountState {
  email: string | null
  syncedAt: number | null
  status: 'idle' | 'busy' | 'offline' | 'error'
  /** Both this device and the online copy hold data: the user has to choose. */
  choose: boolean
}

let saved: Saved | null = null
let pending: { session: Session; remote: Copy } | null = null
try {
  saved = JSON.parse(localStorage.getItem(ACCOUNT) ?? 'null')
} catch {
  // signed out
}

export const account = createMemoryStore<AccountState>({
  email: saved?.session.email ?? null,
  syncedAt: saved?.syncedAt ?? null,
  status: 'idle',
  choose: false,
})

function persist() {
  try {
    if (saved) localStorage.setItem(ACCOUNT, JSON.stringify(saved))
    else localStorage.removeItem(ACCOUNT)
  } catch {
    // signed in for this session only
  }
}

function readLocal(times: Record<string, number>, otherwise: number): Copy {
  const copy: Copy = {}
  for (const key of KEYS) {
    const raw = localStorage.getItem(key)
    if (raw === null) continue
    try {
      copy[key] = { v: JSON.parse(raw), at: times[key] ?? otherwise }
    } catch {
      // unreadable: leave it out
    }
  }
  return copy
}

const remoteCopy = async (s: Session): Promise<Copy> => {
  const data = await fetchCopy(s)
  if (data === null) return {}
  // Never overwrite an online copy this version does not understand.
  if (!isCopy(data)) throw new CloudError('server')
  return data
}

/** Signs in with the emailed code. Afterwards either the two copies are one, or `account.choose` is set. */
export async function signIn(email: string, code: string): Promise<'restored' | 'saved' | 'choose'> {
  const session = await verifyCode(email, code)
  const remote = await remoteCopy(session)
  const local = readLocal({}, Date.now())
  if (!holdsSomething(remote)) {
    await start(session, local, remote)
    return 'saved'
  }
  if (!holdsSomething(local)) {
    await start(session, {}, remote)
    return 'restored'
  }
  pending = { session, remote }
  account.set((a) => ({ ...a, choose: true }))
  return 'choose'
}

/** The user's answer when both sides held data. */
export async function choose(keep: 'online' | 'device') {
  if (!pending) return
  const { session, remote } = pending
  await start(session, keep === 'online' ? {} : readLocal({}, Date.now()), remote)
  pending = null
}

export function cancelChoice() {
  if (pending) void signOutCloud(pending.session).catch(() => {})
  pending = null
  account.set((a) => ({ ...a, choose: false }))
}

async function start(session: Session, local: Copy, remote: Copy) {
  const { all, take, send } = merge(local, remote)
  if (send) await storeCopy(session, all)
  for (const key of take) if (KEYS.includes(key)) applyStored(key, remote[key].v)
  saved = { session, times: Object.fromEntries(Object.entries(all).map(([k, e]) => [k, e.at])), syncedAt: Date.now() }
  persist()
  account.set({ email: session.email, syncedAt: saved.syncedAt, status: 'idle', choose: false })
}

let running: Promise<void> | null = null
let again = false

/** Brings this device and the online copy together. Calls during a run are answered by one more run. */
export function sync(closing = false): Promise<void> {
  if (!saved || !cloudAvailable()) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = run(closing).finally(() => {
    running = null
    if (again) {
      again = false
      void sync()
    }
  })
  return running
}

async function run(closing: boolean) {
  account.set((a) => ({ ...a, status: 'busy' }))
  const mine = saved
  try {
    if (!saved) return
    if (saved.session.until < Date.now() + 60_000) {
      const session = await refreshSession(saved.session)
      if (saved !== mine) return
      saved.session = session
      persist()
    }
    const session = saved.session
    const remote = await remoteCopy(session)
    if (saved !== mine) return
    const local = readLocal(saved.times, 0)
    const { all, take, send } = merge(local, remote)
    if (send) await storeCopy(session, all, closing)
    if (saved !== mine) return
    for (const key of take) {
      // Changed here while the request was under way: the next run settles it.
      if (!KEYS.includes(key) || (saved.times[key] ?? 0) > remote[key].at) continue
      applyStored(key, remote[key].v)
      saved.times[key] = remote[key].at
    }
    saved.syncedAt = Date.now()
    persist()
    account.set((a) => ({ ...a, syncedAt: saved!.syncedAt, status: 'idle' }))
  } catch (e) {
    const kind = e instanceof CloudError ? e.kind : 'server'
    if (kind === 'signed-out' && saved === mine) {
      saved = null
      persist()
      account.set({ email: null, syncedAt: null, status: 'error', choose: false })
    } else account.set((a) => ({ ...a, status: kind === 'offline' ? 'offline' : 'error' }))
  }
}

/** Everything stays on this device; only the connection ends. */
export async function signOut() {
  await sync()
  const session = saved?.session
  saved = null
  persist()
  account.set({ email: null, syncedAt: null, status: 'idle', choose: false })
  if (session) await signOutCloud(session).catch(() => {})
}

/** Deletes the account and the online copy; what is on this device stays. */
export async function removeAccount() {
  if (!saved) return
  if (saved.session.until < Date.now() + 60_000) saved.session = await refreshSession(saved.session)
  await deleteAccount(saved.session)
  saved = null
  persist()
  account.set({ email: null, syncedAt: null, status: 'idle', choose: false })
}

/** Syncs when the app opens or comes back, shortly after every change, and when the app is left. */
export function startSync(): () => void {
  if (!cloudAvailable()) return () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  const unsubscribe = onSaved((key) => {
    if (!saved || !KEYS.includes(key)) return
    // Always later than the version it replaces, even when this device's clock is behind.
    saved.times[key] = Math.max(Date.now(), (saved.times[key] ?? 0) + 1)
    persist()
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void sync()
    }, 3000)
  })
  const onVisibility = () => {
    if (document.visibilityState === 'visible') void sync()
    else if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
      void sync(true)
    }
  }
  const onOnline = () => void sync()
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)
  void sync()
  return () => {
    unsubscribe()
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', onOnline)
  }
}
