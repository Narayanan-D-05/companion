// HTTP, passkeys and alerts. All money rules live in core.mjs.
import express from 'express'
import * as webpush from 'web-push'
import { createHash, randomBytes } from 'node:crypto'
import path from 'node:path'
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { Companion, Store, UserError, normaliseContact } from './core.mjs'
import { CKB_PER_USD, FiberNodes } from './fiber.mjs'

const PORT = Number(process.env.PORT || 4870)
const ORIGINS = (process.env.ORIGIN || `http://localhost:${PORT},http://localhost:5173`).split(',')
const RP_ID = new URL(ORIGINS[0]).hostname
const SECURE = ORIGINS[0].startsWith('https:')
const SEND_SESSION = 15 * 60_000
const LOGIN = 30 * 86_400_000
const FRESH = 5 * 60_000

const store = new Store(process.env.DATA_FILE || 'data/companion.json')
const fiber = new FiberNodes()
const log = (what, msg) => console.log(new Date().toISOString(), what, msg)

// ---------- push alerts ----------
if (!store.d.vapid) { store.d.vapid = webpush.generateVAPIDKeys(); store.save() }
webpush.setVapidDetails(SECURE ? ORIGINS[0] : 'mailto:noreply@example.com', store.d.vapid.publicKey, store.d.vapid.privateKey)
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/
async function notify(a) {
  for (const sub of store.d.push[a.userId] ?? []) {
    try {
      await webpush.sendNotification(sub, JSON.stringify({ id: a.id, title: a.title, body: a.body, url: a.url, tag: a.tag }), { TTL: 1800, urgency: 'high' })
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) store.d.push[a.userId] = store.d.push[a.userId].filter(s => s.endpoint !== sub.endpoint)
      log('push', e.statusCode || e.message)
    }
  }
}

const app = new Companion({
  store, fiber, notify, log,
  holdMs: Number(process.env.HOLD_MINUTES || 30) * 60_000,
  weekMs: Number(process.env.ALLOWANCE_DAYS || 7) * 86_400_000,
})

// ---------- sessions ----------
const hash = s => createHash('sha256').update(s).digest('hex')
function signIn(res, user) {
  const token = randomBytes(32).toString('base64url')
  const s = { userId: user.id, until: Date.now() + LOGIN, sendUntil: Date.now() + SEND_SESSION }
  for (const [k, v] of Object.entries(store.d.sessions)) if (v.until < Date.now()) delete store.d.sessions[k]
  store.d.sessions[hash(token)] = s
  store.save()
  res.cookie('companion', token, { httpOnly: true, sameSite: 'lax', secure: SECURE, maxAge: LOGIN, path: '/' })
}
function auth(req, _res, next) {
  const token = /(?:^|;\s*)companion=([\w-]+)/.exec(req.headers.cookie || '')?.[1]
  const s = token && store.d.sessions[hash(token)]
  if (!s || s.until < Date.now()) return next(new UserError('signed_out', 'Sign in to continue.'))
  req.session = s
  req.sessionKey = hash(token)
  req.user = store.d.users[s.userId]
  next()
}

const challenges = new Map()
const keep = data => {
  const id = randomBytes(16).toString('base64url')
  for (const [k, v] of challenges) if (v.until < Date.now()) challenges.delete(k)
  challenges.set(id, { ...data, until: Date.now() + FRESH })
  return id
}
const take = (id, kind) => {
  const c = challenges.get(id)
  challenges.delete(id)
  if (!c || c.until < Date.now() || c.kind !== kind) throw new UserError('expired', 'That took too long. Try again.')
  return c
}

const hits = new Map()
setInterval(() => hits.clear(), 60_000).unref()
const limit = (req, _res, next) => {
  const n = (hits.get(req.ip) || 0) + 1
  hits.set(req.ip, n)
  next(n > 90 ? new UserError('busy', 'Too many tries. Wait a minute and try again.') : undefined)
}

const web = express()
web.disable('x-powered-by')
if (process.env.TRUST_PROXY) web.set('trust proxy', Number(process.env.TRUST_PROXY))
web.use((_q, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  })
  next()
})
web.use(express.json({ limit: '50kb' }))
const go = fn => (req, res, next) => Promise.resolve(fn(req, res)).then(r => res.json(r ?? { ok: true })).catch(next)

// ---------- create an account / accept an invite ----------
web.get('/api/invite/:code', limit, go(req => app.invite(req.params.code)))
web.post('/api/register/options', limit, go(async req => {
  const { name, code, phone } = req.body
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
  if (!clean) throw new UserError('name', 'Enter your name.')
  if (code) {
    if (app.invite(code).used) throw new UserError('used_invite', 'This family is already set up.')
    if (phone && normaliseContact(phone).includes('@')) throw new UserError('contact', 'Enter a phone number.')
  }
  const options = await generateRegistrationOptions({
    rpName: 'Companion', rpID: RP_ID, userName: clean, userDisplayName: clean, userID: randomBytes(16),
    attestationType: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  })
  return { id: keep({ kind: 'register', challenge: options.challenge, name: clean, code, phone }), options }
}))
web.post('/api/register/verify', limit, go(async (req, res) => {
  const c = take(req.body.id, 'register')
  const v = await verifyRegistrationResponse({ response: req.body.response, expectedChallenge: c.challenge, expectedOrigin: ORIGINS, expectedRPID: RP_ID, requireUserVerification: true })
  if (!v.verified) throw new UserError('passkey', 'That passkey didn’t work. Try again.')
  const user = c.code ? app.acceptInvite(c.code, c) : app.addUser({ name: c.name, role: 'student' })
  const k = v.registrationInfo.credential
  user.creds.push({ id: k.id, publicKey: Buffer.from(k.publicKey).toString('base64url'), counter: k.counter, transports: k.transports })
  signIn(res, user)
  return { role: user.role }
}))

// ---------- sign in ----------
async function checkPasskey(c, response, user) {
  const cred = user?.creds.find(k => k.id === response?.id)
  if (!cred) throw new UserError('unknown_passkey', 'This passkey isn’t part of a family yet. Create an account, or ask for an invite.')
  const v = await verifyAuthenticationResponse({
    response, expectedChallenge: c.challenge, expectedOrigin: ORIGINS, expectedRPID: RP_ID, requireUserVerification: true,
    credential: { id: cred.id, publicKey: Buffer.from(cred.publicKey, 'base64url'), counter: cred.counter, transports: cred.transports },
  })
  if (!v.verified) throw new UserError('passkey', 'That passkey didn’t work. Try again.')
  cred.counter = v.authenticationInfo.newCounter
}
web.post('/api/login/options', limit, go(async () => {
  const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: 'required' })
  return { id: keep({ kind: 'login', challenge: options.challenge }), options }
}))
web.post('/api/login/verify', limit, go(async (req, res) => {
  const c = take(req.body.id, 'login')
  const user = Object.values(store.d.users).find(u => u.creds.some(k => k.id === req.body.response?.id))
  await checkPasskey(c, req.body.response, user)
  signIn(res, user)
  return { role: user.role }
}))
web.post('/api/logout', auth, go((req, res) => { delete store.d.sessions[req.sessionKey]; store.save(); res.clearCookie('companion') }))

// ---------- actions that need a fresh passkey ----------
// The action and its details are part of the challenge, so a passkey answer
// for one thing can never be used for another.
const ACTIONS = {
  'rules.set': (u, d) => app.setRules(u, d),
  'money.extra': (u, d) => app.sendExtra(u, d),
  'hold.stop': (u, d) => app.decide(u, d.id, 'stop'),
  'hold.allow': (u, d) => app.decide(u, d.id, 'allow'),
  'hold.report': (u, d) => app.report(u, d.id),
  'pause.lift': u => app.unpause(u),
  'check.answer': u => app.answerCheck(u, false),
  'check.quiet': u => app.answerCheck(u, true),
  'sos': u => app.sos(u),
  'session.send': (_u, _d, s) => { s.sendUntil = Date.now() + SEND_SESSION; store.save() },
  'safety.show': () => {},
}
web.post('/api/act/options', auth, go(async req => {
  const { type, data = {} } = req.body
  if (!Object.hasOwn(ACTIONS, type)) throw new UserError('action', 'Unknown action.')
  const challenge = createHash('sha256').update(randomBytes(32)).update(JSON.stringify([req.user.id, type, data])).digest()
  const options = await generateAuthenticationOptions({
    rpID: RP_ID, userVerification: 'required', challenge,
    allowCredentials: req.user.creds.map(k => ({ id: k.id, transports: k.transports })),
  })
  return { id: keep({ kind: 'act', challenge: options.challenge, userId: req.user.id, type, data }), options }
}))
web.post('/api/act/verify', auth, go(async req => {
  const c = take(req.body.id, 'act')
  if (c.userId !== req.user.id) throw new UserError('passkey', 'Try again.')
  await checkPasskey(c, req.body.response, req.user)
  return { ok: true, result: await ACTIONS[c.type](req.user, c.data, req.session) }
}))

// ---------- everything else ----------
web.get('/api/state', auth, go(req => {
  if (req.query.visible === '1') app.seen(req.user)
  return { ...app.state(req.user), canSend: req.session.sendUntil > Date.now() }
}))
web.post('/api/preview', auth, go(req => app.preview(req.user, req.body)))
web.post('/api/send', auth, go(req => {
  if (req.session.sendUntil < Date.now()) throw new UserError('need_passkey', 'Confirm it’s you to continue.')
  return app.send(req.user, req.body)
}))
web.get('/api/payment/:id', auth, go(req => app.view(app.payment(req.user, req.params.id), req.user)))
web.post('/api/check', auth, go(req => app.askCheck(req.user)))
web.post('/api/sos/want', auth, go(req => app.sosWant(req.user, req.body.want)))
web.get('/api/stats', go(() => app.stats()))

let network = { at: 0, nodes: {} }
web.get('/api/network', auth, go(async () => {
  if (Date.now() - network.at > 10_000) network = { at: Date.now(), nodes: await fiber.info() }
  return { ...network, ckbPerUsd: CKB_PER_USD }
}))

web.get('/api/push/key', auth, go(() => ({ key: store.d.vapid.publicKey })))
web.post('/api/push', auth, go(req => {
  const s = req.body
  let host = ''
  try { const u = new URL(s.endpoint); if (u.protocol === 'https:') host = u.hostname } catch { /* handled below */ }
  if (!PUSH_HOSTS.test(host) || !s.keys?.p256dh || !s.keys?.auth) throw new UserError('push', 'This browser’s alerts aren’t supported.')
  const list = (store.d.push[req.user.id] ?? []).filter(x => x.endpoint !== s.endpoint)
  store.d.push[req.user.id] = [...list, { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }].slice(-5)
  store.save()
}))
web.post('/api/push/test', auth, limit, go(req => ({ id: app.alert(req.user.id, 'test', 'Alerts are working', 'Companion can reach you here.', '/app', 'test').id })))
// The alert id is random and secret, so only the phone that received it can confirm it.
web.post('/api/alerts/:id/received', limit, go(req => {
  const a = Object.hasOwn(store.d.alerts, req.params.id) && store.d.alerts[req.params.id]
  if (a && !a.deliveredAt) { a.deliveredAt = Date.now(); store.save() }
}))
web.get('/api/alerts/:id', auth, go(req => {
  const a = Object.hasOwn(store.d.alerts, req.params.id) && store.d.alerts[req.params.id]
  return { delivered: !!(a && a.userId === req.user.id && a.deliveredAt) }
}))

web.use('/api', (_q, _r, next) => next(new UserError('missing', 'Not found.')))
const dist = path.resolve('dist')
web.use(express.static(dist, { index: false }))
web.get(/.*/, (_q, res) => res.sendFile(path.join(dist, 'index.html')))

const STATUS = { signed_out: 401, need_passkey: 403, role: 403, not_yours: 404, missing: 404, busy: 429 }
web.use((e, _req, res, _next) => {
  if (e instanceof UserError) return res.status(STATUS[e.code] ?? 400).json({ code: e.code, message: e.message })
  log('error', e.message)
  res.status(500).json({ code: 'server', message: 'Something went wrong. Try again.' })
})

setInterval(() => app.tick().catch(e => log('tick', e.message)), 1000)
web.listen(PORT, process.env.HOST || '127.0.0.1', err => {
  if (err) { log('companion', `could not start: ${err.message}`); process.exit(1) }
  log('companion', `${ORIGINS[0]} (holds last ${app.holdMs / 60_000} min)`)
})
