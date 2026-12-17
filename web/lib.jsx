import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser'

// ---------- wording ----------
export const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
export const isIphone = /iPhone|iPad/.test(navigator.userAgent)
export const FID = isApple ? 'Face ID' : 'fingerprint or face'
export const Fid = isApple ? 'Face ID' : 'Fingerprint or face'
export const supported = () => browserSupportsWebAuthn()

export const usd = (c, always) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: always || c % 100 ? 2 : 0, maximumFractionDigits: 2 })
export const time = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const date = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'long' })
export const day = t => {
  const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  if (d === -1) return 'yesterday'
  if (d > 1 && d < 7) return new Date(t).toLocaleDateString([], { weekday: 'long' })
  return date(t)
}

// ---------- server ----------
export async function api(path, body, method) {
  let res
  try {
    res = await fetch('/api' + path, body === undefined && !method
      ? { signal: AbortSignal.timeout(20_000) }
      : { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(45_000) })
  } catch {
    throw Object.assign(new Error('We can’t reach Companion. Check your connection and try again.'), { code: 'offline' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Object.assign(new Error(data?.message || 'Something went wrong. Try again.'), { code: data?.code || 'offline' })
  return data
}

async function passkey(run) {
  try { return await run() } catch (e) {
    if (e.name === 'InvalidStateError') throw Object.assign(new Error('This phone already has a passkey for that. Sign in instead.'), { code: 'passkey' })
    throw Object.assign(new Error(`${Fid} was cancelled. Nothing was sent.`), { code: 'cancelled' })
  }
}
export async function register(input) {
  const { id, options } = await api('/register/options', input)
  const response = await passkey(() => startRegistration({ optionsJSON: options }))
  return api('/register/verify', { id, response })
}
export async function login() {
  const { id, options } = await api('/login/options', {})
  const response = await passkey(() => startAuthentication({ optionsJSON: options }))
  return api('/login/verify', { id, response })
}
// One family decision, one fresh passkey, tied to exactly this action.
export async function act(type, data = {}) {
  const { id, options } = await api('/act/options', { type, data })
  const response = await passkey(() => startAuthentication({ optionsJSON: options }))
  return (await api('/act/verify', { id, response })).result
}

// ---------- shared state, refreshed every 2 seconds ----------
const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)
export function AppProvider({ children }) {
  const [s, set] = useState({ loading: true })
  const skew = useRef(0)
  const refresh = useCallback(async () => {
    const t0 = Date.now()
    try {
      const data = await api(`/state?visible=${document.visibilityState === 'visible' ? 1 : 0}`)
      skew.current = data.now - (t0 + Date.now()) / 2
      set({ data, at: Date.now() })
      return data
    } catch (e) {
      set(o => e.code === 'signed_out' ? { signedOut: true } : { ...o, loading: false, offline: true })
    }
  }, [])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 2000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])
  return <Ctx.Provider value={{ ...s, refresh, now: () => Date.now() + skew.current }}>{children}</Ctx.Provider>
}

export function useLeft(deadline) {
  const { now } = useApp()
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(t) }, [])
  return Math.max(0, deadline - now())
}
export const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

// Runs an async action once at a time and keeps its error next to the button.
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const lock = useRef(false)
  const run = async fn => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    try { return await fn() } catch (e) { setError(e) } finally { lock.current = false; setBusy(false) }
  }
  return { busy, error, setError, run }
}

// ---------- alerts ----------
const toBytes = k => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
export const alertState = () => {
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone
  if (isIphone && !installed) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'none'
  return Notification.permission === 'denied' ? 'blocked' : 'ready'
}
export async function turnOnAlerts() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Alerts are still off. Allow notifications for this site in your browser settings.')
  try {
    const reg = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    const { key } = await api('/push/key')
    const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) })
    await api('/push', sub.toJSON())
  } catch (e) {
    throw e.code ? e : new Error('This browser couldn’t turn on alerts. Keep this page open, or use another browser.')
  }
}
