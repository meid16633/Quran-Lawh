import { useSyncExternalStore } from 'react'

export interface Route {
  path: string[]
  params: URLSearchParams
}

function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  return { path: path.split('/').filter(Boolean), params: new URLSearchParams(query) }
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return parse(hash)
}

// How many in-app pushes are behind us, so "back" never leaves the app.
let depth = 0

export type Direction = 'forward' | 'back' | 'none'

// Which way the last change of screen went, so the new screen can slide in from the right side.
let direction: Direction = 'none'
let pending: Direction | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    // A change we did not start ourselves is the system's back (or forward) gesture.
    direction = pending ?? 'back'
    pending = null
  })
}

/** How the screen now showing was reached. */
export function lastDirection(): Direction {
  return direction
}

/** Navigate to a hash route. `replace` keeps page turns out of the back-button history. */
export function navigate(to: string, { replace = false } = {}) {
  const hash = '#/' + to.replace(/^\/+/, '')
  if (location.hash === hash) return
  if (replace) {
    pending = 'none'
    location.replace(hash)
  } else {
    depth++
    pending = 'forward'
    location.hash = hash
  }
}

export function back() {
  if (depth > 0) {
    depth--
    pending = 'back'
    history.back()
  } else {
    if (location.hash === '#/') return
    pending = 'back'
    location.replace('#/')
  }
}
