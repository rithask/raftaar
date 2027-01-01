import { dehydrate, hydrate, type Query, type QueryClient } from '@tanstack/react-query'
import { keys } from './queries'

/**
 * What the app last showed, kept on the phone between launches, so opening it shows the garage straight away and
 * then refreshes it from the server, instead of waiting for the server first (which, on a slow connection, is
 * the wait you feel). Only what a launch needs is kept, only while you're signed in, and only for this version of
 * the app (data from an older one may be shaped differently). Signing out, or the server saying you're no longer
 * signed in, forgets it.
 */

declare const __APP_VERSION__: string
const KEY = `raftaar.kept.${__APP_VERSION__}`
/** Kept data older than this is left: a week away, and it's quicker to wait for the server than to show a surprise. */
const MAX_AGE_MS = 7 * 24 * 3600 * 1000
/** How many vehicle pages are kept, most recently seen first (each is tens of KB). */
const VEHICLE_PAGES = 5
/** The queries a launch needs, by their first key (see keys in queries.ts). */
const KEPT = new Set<unknown>([keys.me[0], keys.garage[0], keys.vehicles[0], keys.vehiclePages[0], keys.inbox[0], keys.documents[0]])

type Kept = { at: number; state: ReturnType<typeof dehydrate> }

/** Puts back what the last launch kept (before anything is fetched), and drops what older versions kept. */
export function restoreKept(client: QueryClient) {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith('raftaar.kept.') && key !== KEY) localStorage.removeItem(key)
    const saved = localStorage.getItem(KEY)
    if (!saved) return
    const kept = JSON.parse(saved) as Kept
    if (Date.now() - kept.at >= MAX_AGE_MS) return
    hydrate(client, kept.state)
    // only to show while the server answers: each is fetched again as soon as it's on screen, the sign-in check too
    void client.invalidateQueries({ refetchType: 'none' })
  } catch {
    // storage unavailable or unreadable: the app just loads from the server
  }
}

/** From now on, keeps what's needed whenever it changes (a second after, so a burst of updates is one save). */
export function keepFromNowOn(client: QueryClient) {
  let timer: number | undefined
  const save = () => {
    window.clearTimeout(timer)
    timer = undefined
    write(client)
  }
  client.getQueryCache().subscribe(() => {
    window.clearTimeout(timer)
    timer = window.setTimeout(save, 1000)
  })
  // leaving the app (switching away on a phone) saves at once rather than losing the last second
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer !== undefined) save() })
}

/** Forgets everything kept (signing out). */
export function forgetKept() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing kept, or nothing to forget
  }
}

function write(client: QueryClient) {
  const me = client.getQueryData<{ username: string | null }>(keys.me)
  if (!me?.username) return forgetKept()
  const vehiclePages = new Set(client.getQueryCache().findAll({ queryKey: keys.vehiclePages })
    .filter((query) => query.state.status === 'success' && query.queryKey.length === 2)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .slice(0, VEHICLE_PAGES))
  const keep = (query: Query) => query.state.status === 'success' && KEPT.has(query.queryKey[0])
    && (query.queryKey[0] !== keys.vehiclePages[0] || vehiclePages.has(query))
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), state: dehydrate(client, { shouldDehydrateQuery: keep }) } satisfies Kept))
  } catch {
    // full or unavailable: the next launch loads from the server, as before
  }
}
