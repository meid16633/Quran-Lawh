/**
 * The account server: a Supabase project that keeps one online copy per user, reachable only by that user (see
 * supabase/schema.sql). Both values are public by design; the row rules on the server protect the data.
 * While they are empty the app has no accounts at all.
 */
const URL_ = import.meta.env.VITE_CLOUD_URL ?? ''
const KEY = import.meta.env.VITE_CLOUD_KEY ?? ''

export const cloudAvailable = () => Boolean(URL_ && KEY)

/** Turned on once signing in has been tried on real phones. Until then only the test link shows it. */
const ACCOUNTS_OPEN: boolean = false
const TESTER = 'lawh-test-accounts'

/** Whether to offer signing in. Opening `#/settings?account=1` turns it on for that browser. */
export function accountsShown(params?: URLSearchParams): boolean {
  if (!cloudAvailable()) return false
  if (ACCOUNTS_OPEN) return true
  try {
    if (params?.get('account') === '1') localStorage.setItem(TESTER, '1')
    return localStorage.getItem(TESTER) === '1'
  } catch {
    return params?.get('account') === '1'
  }
}

export interface Session {
  access: string
  refresh: string
  /** When the access token runs out (ms). */
  until: number
  user: string
  email: string
}

export class CloudError extends Error {
  constructor(
    readonly kind: 'offline' | 'limit' | 'code' | 'signed-out' | 'email' | 'server',
    readonly status = 0,
  ) {
    super(kind)
  }
}

async function call(path: string, init: { method?: string; body?: unknown; token?: string; prefer?: string; keepalive?: boolean } = {}) {
  let res: Response
  try {
    const body = init.body === undefined ? undefined : JSON.stringify(init.body)
    res = await fetch(URL_ + path, {
      method: init.method ?? 'POST',
      headers: {
        apikey: KEY,
        ...(body && { 'Content-Type': 'application/json' }),
        ...(init.token && { Authorization: `Bearer ${init.token}` }),
        ...(init.prefer && { Prefer: init.prefer }),
      },
      body,
      // Lets a save finish while the app is being closed; browsers allow this for small bodies only.
      keepalive: Boolean(init.keepalive && (!body || new Blob([body]).size < 60_000)),
    })
  } catch {
    throw new CloudError('offline')
  }
  const text = await res.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    // not JSON
  }
  return { ok: res.ok, status: res.status, json }
}

function sessionOf(json: any): Session {
  if (!json?.access_token || !json.refresh_token || !json.user?.id) throw new CloudError('server')
  return {
    access: json.access_token,
    refresh: json.refresh_token,
    until: Date.now() + (json.expires_in ?? 3600) * 1000,
    user: json.user.id,
    email: json.user.email ?? '',
  }
}

/** Emails a one-time code. */
export async function sendCode(email: string) {
  const r = await call('/auth/v1/otp', { body: { email, create_user: true } })
  if (r.ok) return
  if (r.status === 429) throw new CloudError('limit', 429)
  if (r.status === 400 || r.status === 422) throw new CloudError('email', r.status)
  throw new CloudError('server', r.status)
}

export async function verifyCode(email: string, token: string): Promise<Session> {
  const r = await call('/auth/v1/verify', { body: { type: 'email', email, token } })
  if (r.ok) return sessionOf(r.json)
  if (r.status === 429) throw new CloudError('limit', 429)
  if (r.status >= 500) throw new CloudError('server', r.status)
  throw new CloudError('code', r.status)
}

export async function refreshSession(s: Session): Promise<Session> {
  const r = await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } })
  if (r.ok) return sessionOf(r.json)
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new CloudError('signed-out', r.status)
  throw new CloudError(r.status === 429 ? 'limit' : 'server', r.status)
}

export async function signOutCloud(s: Session) {
  await call('/auth/v1/logout?scope=local', { token: s.access })
}

function check(r: { ok: boolean; status: number }) {
  if (!r.ok) throw new CloudError(r.status === 401 ? 'signed-out' : 'server', r.status)
}

export async function fetchCopy(s: Session): Promise<unknown> {
  const r = await call(`/rest/v1/backups?select=data&user_id=eq.${s.user}`, { method: 'GET', token: s.access })
  check(r)
  return r.json?.[0]?.data ?? null
}

export async function storeCopy(s: Session, data: unknown, keepalive = false) {
  check(
    await call('/rest/v1/backups?on_conflict=user_id', {
      body: { user_id: s.user, data },
      token: s.access,
      prefer: 'resolution=merge-duplicates,return=minimal',
      keepalive,
    }),
  )
}

/** Deletes the account and, with it, the online copy. */
export async function deleteAccount(s: Session) {
  check(await call('/rest/v1/rpc/delete_my_account', { body: {}, token: s.access }))
}
