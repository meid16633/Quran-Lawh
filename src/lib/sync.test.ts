import { beforeEach, describe, expect, it, vi } from 'vitest'

class MemoryStorage {
  map = new Map<string, string>()
  get length() {
    return this.map.size
  }
  key = (i: number) => [...this.map.keys()][i] ?? null
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => void this.map.set(k, v)
  removeItem = (k: string) => void this.map.delete(k)
}

const server = vi.hoisted(() => ({ copy: null as unknown, fail: null as string | null, stores: 0 }))
vi.mock('./cloud', () => {
  class CloudError extends Error {
    constructor(readonly kind: string) {
      super(kind)
    }
  }
  const session = { access: 'a', refresh: 'r', until: Date.now() + 1e9, user: 'u', email: 'a@b.c' }
  const guard = () => {
    if (server.fail) throw new CloudError(server.fail)
  }
  return {
    CloudError,
    cloudAvailable: () => true,
    verifyCode: async () => session,
    refreshSession: async () => session,
    signOutCloud: async () => {},
    deleteAccount: async () => void (server.copy = null),
    fetchCopy: async () => (guard(), structuredClone(server.copy)),
    storeCopy: async (_: unknown, data: unknown) => {
      guard()
      server.stores++
      server.copy = structuredClone(data)
    },
  }
})

/** A device: its own storage and its own running app. */
async function device(storage = new MemoryStorage()) {
  vi.resetModules()
  globalThis.localStorage = storage as unknown as Storage
  const use = () => void (globalThis.localStorage = storage as unknown as Storage)
  const hifz = await import('./hifz')
  const sync = await import('./sync')
  const store = await import('./store')
  return { storage, use, ...hifz, ...sync, ...store }
}

const mark = (page: number) => ({ ayah: page * 10, page, at: 1 })

describe('merge', () => {
  it('keeps the later of each item', () => {
    const r = { a: { v: 1, at: 5 }, b: { v: 2, at: 5 }, c: { v: 3, at: 5 } }
    const l = { a: { v: 9, at: 6 }, b: { v: 9, at: 4 }, d: { v: 9, at: 1 } }
    return import('./sync').then(({ merge }) => {
      const m = merge(l, r)
      expect(Object.fromEntries(Object.entries(m.all).map(([k, e]) => [k, e.v]))).toEqual({ a: 9, b: 2, c: 3, d: 9 })
      expect(m.take.sort()).toEqual(['b', 'c'])
      expect(m.send).toBe(true)
      expect(merge(r, r)).toMatchObject({ take: [], send: false })
    })
  })
})

describe('account', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' })
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
    Object.assign(server, { copy: null, fail: null, stores: 0 })
  })

  it('brings the wird mark back after the app was deleted', async () => {
    const before = await device()
    before.wirdMark.set(mark(319))
    before.khatma.set({ start: 1, pagesPerDay: 3, progress: 318 })
    expect(await before.signIn('a@b.c', '123456')).toBe('saved')

    const after = await device()
    // Opening the new app and looking at a page is not something to lose.
    after.lastRead.set({ page: 1, at: 1 })
    expect(await after.signIn('a@b.c', '123456')).toBe('restored')
    expect(after.wirdMark.get()).toMatchObject({ page: 319 })
    expect(after.khatma.get()).toMatchObject({ progress: 318 })
  })

  it('asks when both sides have data, and changes nothing until the answer', async () => {
    const one = await device()
    one.wirdMark.set(mark(319))
    await one.signIn('a@b.c', '1')

    for (const [keep, page] of [['online', 319], ['device', 50]] as const) {
      const two = await device()
      two.wirdMark.set(mark(50))
      expect(await two.signIn('a@b.c', '1')).toBe('choose')
      expect(two.wirdMark.get()!.page).toBe(50)
      expect((server.copy as any)['lawh:wird-mark'].v.page).toBe(319)
      await two.choose(keep)
      expect(two.wirdMark.get()!.page).toBe(page)
      expect((server.copy as any)['lawh:wird-mark'].v.page).toBe(page)
    }
  })

  it('saves later changes, also those made offline', async () => {
    const d = await device()
    await d.signIn('a@b.c', '1')
    const stop = d.startSync()
    await d.sync()
    server.fail = 'offline'
    d.wirdMark.set(mark(320))
    await d.sync()
    expect(d.account.get()).toMatchObject({ status: 'offline', email: 'a@b.c' })
    server.fail = null
    await d.sync()
    expect((server.copy as any)['lawh:wird-mark'].v.page).toBe(320)
    const n = server.stores
    await d.sync()
    expect(server.stores).toBe(n)
    stop()
  })

  it('carries changes from one device to another that is signed in', async () => {
    const one = await device()
    one.wirdMark.set(mark(10))
    await one.signIn('a@b.c', '1')
    const stop = one.startSync()
    const two = await device()
    await two.signIn('a@b.c', '1')
    one.use()
    one.wirdMark.set(mark(11))
    await one.sync()
    await one.sync()
    two.use()
    await two.sync()
    expect(two.wirdMark.get()!.page).toBe(11)
    stop()
  })

  it('never overwrites an online copy it does not understand', async () => {
    const d = await device()
    d.wirdMark.set(mark(10))
    server.copy = { from: 'the future' }
    await expect(d.signIn('a@b.c', '1')).rejects.toThrow()
    expect(server.copy).toEqual({ from: 'the future' })
  })

  it('keeps the data on the device after signing out or when the session ends', async () => {
    const d = await device()
    d.wirdMark.set(mark(10))
    await d.signIn('a@b.c', '1')
    expect(d.storage.getItem('lawh-account')).toContain('"refresh"')
    server.fail = 'signed-out'
    await d.sync()
    expect(d.account.get()).toMatchObject({ email: null, status: 'error' })
    expect(d.storage.getItem('lawh-account')).toBeNull()
    expect(d.wirdMark.get()!.page).toBe(10)
    server.fail = null
    if ((await d.signIn('a@b.c', '1')) === 'choose') await d.choose('device')
    await d.signOut()
    expect(d.wirdMark.get()!.page).toBe(10)
    expect(d.account.get().email).toBeNull()
  })
})
