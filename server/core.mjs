// All Companion rules. No HTTP and no passkeys here, so it can be tested directly.
import { createHmac, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { newSecret } from './fiber.mjs'

export const DAY = 86_400_000
// The test money is shared by every family on the same channels.
const MAX_IN = 200_000, MAX_BALANCE = 500_000
export class UserError extends Error { constructor(code, message) { super(message); this.code = code } }
const id = (n = 9) => randomBytes(n).toString('base64url')
export const money = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })

// ---------- storage ----------
const EMPTY = { secret: '', users: {}, invites: {}, families: {}, payments: {}, reports: [], alerts: {}, sessions: {}, push: {} }
export class Store {
  constructor(file) {
    this.file = file
    this.d = structuredClone(EMPTY)
    if (file && fs.existsSync(file)) Object.assign(this.d, JSON.parse(fs.readFileSync(file, 'utf8')))
    if (!this.d.secret) { this.d.secret = randomBytes(32).toString('hex'); this.save() }
  }
  save() {
    if (!this.file) return
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.d))
    fs.renameSync(this.file + '.tmp', this.file)
  }
}

// ---------- input ----------
export function normaliseContact(raw) {
  const s = String(raw ?? '').trim()
  if (s.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new UserError('contact', 'Check the email address.')
    return s.toLowerCase()
  }
  const n = s.replace(/[\s().-]/g, '')
  if (!n) throw new UserError('contact', 'Enter a phone number or email.')
  if (!n.startsWith('+')) throw new UserError('contact', 'Add the country code, like +91.')
  if (!/^\+\d{7,15}$/.test(n)) throw new UserError('contact', 'Check the phone number.')
  return n
}
export function maskContact(c) {
  if (c.includes('@')) { const [u, d] = c.split('@'); return `${u[0]}•••@${d}` }
  return `${c.startsWith('+1') ? '+1' : c.slice(0, 3)} ••• ••• ${c.slice(-4)}`
}
const cents = (v, field = 'amount') => {
  const n = Math.round(Number(v) * 100)
  if (!Number.isFinite(n) || n <= 0) throw new UserError(field, 'Enter an amount.')
  if (n > 100_000_000) throw new UserError(field, 'Enter a smaller amount.')
  return n
}
const text = (v, max, field, msg) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  if (!s && msg) throw new UserError(field, msg)
  return s
}

// ---------- the hold rules, first match wins ----------
export function classify({ paused, trusted, cents, limit, reported, checkWaiting }) {
  if (paused) return { hold: true, reason: 'paused' }
  if (trusted) return cents > limit ? { hold: true, reason: 'limit' } : { hold: false, reason: 'trusted' }
  if (reported) return { hold: true, reason: 'reported' }
  if (checkWaiting) return { hold: true, reason: 'check' }
  return { hold: true, reason: 'new' }
}

// Fixed rules name the likely scam. This never decides anything.
const SCAMS = [
  [/officer|police|immigration|visa|bond|arrest|warrant|customs|\bice\b|uscis|\birs\b|\bfbi\b|\bcbi\b|court|deport|sevis/i, 'fake officer scam', 'Real officers never ask for payment by phone.'],
  [/gift ?card|voucher|itunes|steam card/i, 'gift card scam', 'No real office or company takes payment in gift cards.'],
  [/parcel|courier|fedex|dhl/i, 'fake parcel scam', 'Courier companies do not ask for money to clear your name.'],
  [/\bjob\b|recruit|training fee|onboarding fee|work from home/i, 'fake job scam', 'Real employers do not ask you to pay to start work.'],
  [/invest|crypto|bitcoin|trading/i, 'investment scam', 'Nobody can promise a return on your money.'],
  [/tech support|virus|remote access|anydesk/i, 'fake support scam', 'Real support staff never ask you to send money.'],
]
export function explain(p) {
  const hit = SCAMS.find(([re]) => re.test(`${p.payee.name} ${p.reason}`))
  return hit ? { label: hit[1], advice: hit[2] } : null
}

export class Companion {
  constructor({ store, fiber, holdMs = 30 * 60_000, weekMs = 7 * DAY, notify = () => {}, now = Date.now, log = () => {} }) {
    Object.assign(this, { store, fiber, holdMs, weekMs, notify, now, log })
    this.busy = new Set()
  }
  get d() { return this.store.d }
  contactKey(c) { return createHmac('sha256', this.d.secret).update(c).digest('hex') }

  // ---------- people ----------
  addUser({ name, role, phone, familyId = null }) {
    const u = { id: id(16), name: text(name, 40, 'name', 'Enter your name.'), role, familyId, phone: phone || null, creds: [], at: this.now() }
    this.d.users[u.id] = u
    if (role === 'student') { u.invite = id(12); this.d.invites[u.invite] = { studentId: u.id, usedAt: null } }
    this.store.save()
    return u
  }
  invite(code) {
    const i = Object.hasOwn(this.d.invites, code) && this.d.invites[code]
    if (!i) throw new UserError('bad_invite', 'This link isn’t valid. Ask your child to send a new one.')
    return { student: this.d.users[i.studentId].name, used: !!i.usedAt }
  }
  acceptInvite(code, { name, phone }) {
    const { used } = this.invite(code), i = this.d.invites[code]
    if (used) throw new UserError('used_invite', 'This family is already set up.')
    const guardian = this.addUser({ name, role: 'guardian', phone: phone ? normaliseContact(phone) : null })
    const f = {
      id: id(), studentId: i.studentId, guardianId: guardian.id, balance: 0, rules: null, trusted: [],
      nextAllowanceAt: null, pause: null, check: null, video: `companion-${randomBytes(12).toString('hex')}`, at: this.now(),
    }
    this.d.families[f.id] = f
    guardian.familyId = this.d.users[i.studentId].familyId = f.id
    i.usedAt = this.now()
    this.store.save()
    return guardian
  }
  family(user) {
    const f = this.d.families[user.familyId]
    if (!f) throw new UserError('no_family', 'You are not in a family yet.')
    return f
  }
  only(user, role) { if (user.role !== role) throw new UserError('role', 'Only the other person in your family can do this.') }
  names(f) { return { student: this.d.users[f.studentId].name, guardian: this.d.users[f.guardianId].name } }

  // ---------- alerts ----------
  alert(userId, kind, title, body, url, tag = kind) {
    const a = { id: id(16), userId, kind, title, body, url, tag, at: this.now(), deliveredAt: null, seenAt: null }
    this.d.alerts[a.id] = a
    this.store.save()
    Promise.resolve(this.notify(a)).catch(e => this.log('alert', e.message))
    return a
  }
  seen(user) {
    let changed = false
    for (const a of Object.values(this.d.alerts)) if (a.userId === user.id && !a.seenAt) { a.seenAt = this.now(); changed = true }
    if (changed) this.store.save()
  }

  // ---------- rules ----------
  setRules(user, input) {
    this.only(user, 'guardian')
    const f = this.family(user), first = !f.rules, seen = new Set()
    const weekly = cents(input.weekly, 'weekly'), limit = cents(input.limit, 'limit')
    if (weekly > MAX_IN) throw new UserError('weekly', `This test version sends up to ${money(MAX_IN)} at a time.`)
    const trusted = (Array.isArray(input.trusted) ? input.trusted : []).slice(0, 30).map(t => {
      if (t.id) {
        const known = f.trusted.find(x => x.id === t.id)
        if (!known) throw new UserError('trusted', 'Add that person again.')
        return known
      }
      const c = normaliseContact(t.contact)
      return { id: id(6), key: this.contactKey(c), name: text(t.name, 40, 'trusted', 'Enter their name.'), masked: maskContact(c) }
    }).filter(t => !seen.has(t.key) && seen.add(t.key))
    f.trusted = trusted
    f.rules = { weekly, limit, at: this.now(), until: this.now() + 365 * DAY }
    if (first) f.nextAllowanceAt = this.now()
    this.store.save()
    this.tick()
  }

  // ---------- money in ----------
  moneyIn(f, kind, amount, extra = {}) {
    const p = { id: id(), familyId: f.id, kind, cents: amount, status: 'sending', at: this.now(), secret: newSecret(), invoice: null, ...extra }
    p.hash = p.secret.hash
    this.d.payments[p.id] = p
    this.store.save()
    return p
  }
  async sendExtra(user, input) {
    this.only(user, 'guardian')
    const f = this.family(user)
    if (f.pause) throw new UserError('paused', 'Payments are paused. Lift the pause first.')
    const amount = cents(input.amount)
    if (amount > MAX_IN) throw new UserError('amount', `This test version sends up to ${money(MAX_IN)} at a time.`)
    if (f.balance + amount > MAX_BALANCE) throw new UserError('amount', `This test version holds up to ${money(MAX_BALANCE)} for each family.`)
    const p = this.moneyIn(f, 'extra', amount)
    await this.drive(p)
    if (p.status === 'failed') throw new UserError('fiber', 'That didn’t go through, so nothing was sent. Try a smaller amount.')
    return this.view(p, user)
  }

  // ---------- money out ----------
  payeeOf(f, input) {
    if (input.trustedId) {
      const t = f.trusted.find(x => x.id === input.trustedId)
      if (!t) throw new UserError('to', 'Choose who to pay.')
      return { ...t, trusted: true }
    }
    const name = text(input.name, 40, 'name', 'Enter their name.')
    const c = normaliseContact(input.contact), key = this.contactKey(c)
    const t = f.trusted.find(x => x.key === key)
    return t ? { ...t, trusted: true } : { key, name, masked: maskContact(c), trusted: false }
  }
  reportsFor(key, except) { return new Set(this.d.reports.filter(r => r.key === key && r.familyId !== except).map(r => r.familyId)).size }
  verdict(f, payee, amount) {
    return classify({
      paused: !!f.pause, trusted: payee.trusted, cents: amount, limit: f.rules.limit,
      reported: this.reportsFor(payee.key) > 0, checkWaiting: f.check?.status === 'waiting',
    })
  }
  // Tells the student beforehand what will happen, using the same rules as send().
  preview(user, input) {
    this.only(user, 'student')
    const f = this.family(user)
    if (!f.rules) throw new UserError('no_rules', 'The family rules aren’t set yet.')
    return this.verdict(f, this.payeeOf(f, input), cents(input.amount))
  }
  async send(user, input) {
    this.only(user, 'student')
    const f = this.family(user)
    if (!f.rules) throw new UserError('no_rules', `${this.names(f).guardian} hasn’t set the family rules yet.`)
    const requestId = text(input.requestId, 64, 'request', 'Try again.')
    // A repeated tap, or a retry after a lost connection, returns the first payment.
    const same = Object.values(this.d.payments).find(p => p.familyId === f.id && p.requestId === requestId)
    if (same) return this.view(same, user)
    const amount = cents(input.amount)
    if (amount > f.balance) throw new UserError('amount', `You have ${money(f.balance)}. Enter a smaller amount.`)
    const reason = text(input.reason, 140, 'reason', 'Tell us what this is for.')
    const payee = this.payeeOf(f, input), v = this.verdict(f, payee, amount)
    const p = this.moneyIn(f, 'out', amount, {
      requestId, payee, reason, onCall: !!input.onCall, hold: v.hold, holdReason: v.reason,
      callMins: input.onCall ? Math.min(600, Math.max(0, Math.round(Number(input.callMins) || 0))) : 0,
    })
    f.balance -= amount
    this.store.save()
    await this.drive(p)
    if (p.status === 'failed') throw new UserError('fiber', 'That didn’t go through, so nothing was sent. Try again.')
    return this.view(p, user)
  }

  // Moves one payment forward. Each step can be repeated safely after a crash,
  // and the sender's own Fiber node is the final word on what happened.
  async drive(p) {
    if (this.busy.has(p.id)) return
    this.busy.add(p.id)
    const f = this.d.families[p.familyId], fiber = this.fiber, out = p.kind === 'out'
    const from = out ? 'student' : 'family', to = out ? 'payee' : 'student'
    const finish = (status, credit) => {
      if (credit) f.balance += p.cents
      p.status = status
      p.doneAt = this.now()
      this.store.save()
    }
    try {
      if (p.status === 'sending') {
        if (!p.invoice) {
          p.invoice = await fiber.invoice(to, {
            cents: p.cents, description: out ? 'Companion payment' : 'Companion allowance', feeRoom: !out,
            ...(p.hold ? { hash: p.hash } : { preimage: p.secret.preimage }),
          })
          this.store.save()
        }
        if (await fiber.paymentStatus(from, p.hash) === null) {
          try { await fiber.pay(from, p.invoice) } catch (e) {
            // The call may have been accepted before the connection dropped, so ask the node.
            if (await fiber.paymentStatus(from, p.hash) === null) {
              if (/timeout|abort|fetch failed/i.test(`${e.name} ${e.message}`)) throw e
              this.log('pay', e.message)
              return finish('failed', out)
            }
          }
        }
        if (p.hold) {
          if (await fiber.waitInvoice(to, p.hash, 'Received', 15_000)) {
            p.deadline = this.now() + this.holdMs
            p.status = 'held'
            this.store.save()
            this.alert(f.guardianId, 'held', `${this.names(f).student} needs an answer`, `${money(p.cents)} to ${p.payee.name}. Not sure? Stop it.`, `/hold/${p.id}`, p.id)
          } else if (await fiber.paymentStatus(from, p.hash) === 'Failed') finish('failed', true)
        } else if (await fiber.waitPayment(from, p.hash, 'Success', 15_000)) {
          finish(out ? 'paid' : 'arrived', !out)
          if (!out) this.alert(f.studentId, 'allowance', p.kind === 'extra' ? 'Extra money arrived' : 'Your allowance arrived', `${money(p.cents)} from ${this.names(f).guardian}.`, '/student')
        } else finish('failed', out)
      } else if (p.status === 'deciding') {
        const allow = p.want === 'allow'
        if (['Inflight', 'Created'].includes(await fiber.paymentStatus('student', p.hash)) && await fiber.invoiceStatus('payee', p.hash) === 'Received') {
          if (allow) await fiber.settle('payee', p.hash, p.secret.preimage)
          else await fiber.cancel('payee', p.hash)
        }
        await fiber.waitPayment('student', p.hash, allow ? 'Success' : 'Failed', 15_000)
        const end = await fiber.paymentStatus('student', p.hash)
        if (end !== 'Success' && end !== 'Failed') return
        p.settleMs = this.now() - p.decidedAt
        if (end === 'Success') finish('allowed', false)
        else finish(p.want === 'expire' ? 'expired' : 'stopped', true)
        this.alert(f.studentId, 'decision', p.want === 'expire' ? 'Your money is back' : `${this.names(f).guardian} answered`, 'Open Companion to see the result.', `/hold/${p.id}`, p.id)
      }
    } catch (e) { this.log(`drive ${p.id}`, e.message) } finally { this.busy.delete(p.id) }
  }
  payment(user, pid) {
    const p = Object.hasOwn(this.d.payments, pid) && this.d.payments[pid]
    if (!p || p.familyId !== user.familyId) throw new UserError('not_yours', 'This link is for another family.')
    return p
  }
  async decide(user, pid, want) {
    this.only(user, 'guardian')
    const p = this.payment(user, pid), f = this.family(user), late = `Time ran out first. ${this.names(f).student} has the money back.`
    if (p.status !== 'held') throw new UserError('decided', p.want === 'expire' ? late : 'This was already decided.')
    if (this.now() >= p.deadline) { this.tick(); throw new UserError('decided', late) }
    if (want === 'allow' && f.pause) throw new UserError('paused', 'Payments are paused. Lift the pause first, or stop this payment.')
    Object.assign(p, { status: 'deciding', want, decidedAt: this.now(), signed: { by: user.name, at: this.now() } })
    this.store.save()
    await this.drive(p)
    return this.view(p, user)
  }
  report(user, pid) {
    this.only(user, 'guardian')
    const p = this.payment(user, pid)
    if (p.status !== 'stopped') throw new UserError('report', 'You can report someone after stopping a payment to them.')
    if (!this.d.reports.some(r => r.key === p.payee.key && r.familyId === p.familyId)) this.d.reports.push({ key: p.payee.key, familyId: p.familyId, at: this.now() })
    p.reportedByUs = true
    this.store.save()
  }

  // ---------- checks, SOS, pause ----------
  askCheck(user) {
    this.only(user, 'guardian')
    const f = this.family(user)
    f.check = { nonce: id(), at: this.now(), status: 'waiting' }
    this.alert(f.studentId, 'check', `${user.name} is checking on you`, 'Open Companion to answer.', `/student/check?nonce=${f.check.nonce}`)
  }
  answerCheck(user, quiet) {
    this.only(user, 'student')
    const f = this.family(user)
    if (f.check?.status !== 'waiting') throw new UserError('no_check', 'Nothing to answer right now.')
    f.check = { ...f.check, status: quiet ? 'quiet' : 'answered', answeredAt: this.now() }
    if (quiet && !f.pause) this.pause(f, 'quiet')
    this.store.save()
  }
  pause(f, kind) {
    const name = this.names(f).student
    const a = kind === 'sos'
      ? this.alert(f.guardianId, 'sos', `${name} asked for help`, 'Payments are paused. Call them now.', '/guardian/frozen')
      : this.alert(f.guardianId, 'quiet', `${name} can’t talk freely`, 'Payments are paused. Someone may be with them.', '/guardian/frozen')
    f.pause = { kind, at: this.now(), want: null, alertId: a.id }
    this.store.save()
  }
  sos(user) {
    this.only(user, 'student')
    const f = this.family(user)
    if (f.pause?.kind !== 'sos') this.pause(f, 'sos')
  }
  sosWant(user, want) {
    this.only(user, 'student')
    const f = this.family(user)
    if (f.pause?.kind !== 'sos') throw new UserError('no_sos', 'Nothing to add right now.')
    if (!['Gift cards', 'Bank transfer', 'Wire', 'Crypto', 'Other'].includes(want)) throw new UserError('want', 'Choose one.')
    f.pause.want = want
    this.store.save()
  }
  unpause(user) {
    this.only(user, 'guardian')
    this.family(user).pause = null
    this.store.save()
  }

  // ---------- the agent: allowance, returns, reminders, recovery ----------
  tick() {
    const now = this.now(), jobs = []
    for (const p of Object.values(this.d.payments)) {
      if (p.status === 'held') {
        if (now >= p.deadline) {
          Object.assign(p, { status: 'deciding', want: 'expire', decidedAt: now })
          this.store.save()
        } else if (!p.reminded && this.holdMs > 15 * 60_000 && p.deadline - now <= 10 * 60_000) {
          p.reminded = true
          const f = this.d.families[p.familyId]
          this.alert(f.guardianId, 'reminder', '10 minutes left', `If you don’t answer, ${this.names(f).student} gets the money back.`, `/hold/${p.id}`, p.id)
        }
      }
      if (p.kind !== 'allowance' && (p.status === 'sending' || p.status === 'deciding')) jobs.push(this.drive(p))
    }
    for (const f of Object.values(this.d.families)) {
      if (!f.rules || f.pause || now < f.nextAllowanceAt || now > f.rules.until || now < (f.retryAt || 0)) continue
      // One allowance per due date, however often this runs.
      const due = f.nextAllowanceAt
      const p = Object.values(this.d.payments).find(x => x.familyId === f.id && x.due === due && x.status !== 'failed')
        ?? this.moneyIn(f, 'allowance', f.rules.weekly, { due })
      jobs.push(this.drive(p).then(() => {
        if (p.status === 'arrived' && f.nextAllowanceAt === due) { f.nextAllowanceAt = due + this.weekMs; f.retryAt = 0 }
        else if (p.status === 'failed') f.retryAt = this.now() + 60_000
        else return
        this.store.save()
      }))
    }
    return Promise.all(jobs)
  }

  // ---------- what each person may see ----------
  view(p, viewer) {
    const v = {
      id: p.id, kind: p.kind, cents: p.cents, status: p.status, at: p.at, doneAt: p.doneAt, deadline: p.deadline, want: p.want,
      hash: p.hash, settleMs: p.settleMs, hold: !!p.hold, holdReason: p.holdReason, reason: p.reason, signed: p.signed,
      payee: p.payee && { name: p.payee.name, masked: p.payee.masked, trusted: p.payee.trusted },
    }
    if (p.kind === 'out' && viewer.role === 'guardian') Object.assign(v, {
      onCall: p.onCall, callMins: p.callMins, explain: p.hold && !p.payee.trusted ? explain(p) : null,
      reports: this.reportsFor(p.payee.key, p.familyId), reportedByUs: !!p.reportedByUs,
    })
    return v
  }
  state(user) {
    const base = { now: this.now(), holdMs: this.holdMs, me: { name: user.name, role: user.role }, invite: user.invite, alertsOn: !!this.d.push[user.id]?.length }
    if (!user.familyId) return { ...base, family: null, holds: [], activity: [] }
    const f = this.family(user), student = user.role === 'student'
    const list = Object.values(this.d.payments).filter(p => p.familyId === f.id && p.status !== 'failed').sort((a, b) => b.at - a.at)
    const alerted = f.pause && this.d.alerts[f.pause.alertId]
    const sos = f.pause?.kind === 'sos'
    return {
      ...base,
      family: {
        ...this.names(f), guardianPhone: this.d.users[f.guardianId].phone, balance: f.balance, rules: f.rules,
        trusted: f.trusted.map(({ id, name, masked }) => ({ id, name, masked })), nextAllowanceAt: f.nextAllowanceAt, video: f.video,
        // The student's phone never receives the fact that a quiet signal was used.
        pause: f.pause && (student
          ? { sos, want: f.pause.want, told: sos && !!(alerted?.deliveredAt || alerted?.seenAt) }
          : { kind: f.pause.kind, at: f.pause.at, want: f.pause.want }),
        check: f.check && (!student || f.check.status === 'waiting') ? f.check : null,
      },
      holds: list.filter(p => ['held', 'deciding'].includes(p.status)).sort((a, b) => a.deadline - b.deadline).map(p => this.view(p, user)),
      activity: list.slice(0, 100).map(p => this.view(p, user)),
    }
  }
  stats() {
    const ps = Object.values(this.d.payments).filter(p => p.hold && p.deadline)
    const times = ps.filter(p => p.status === 'stopped').map(p => p.decidedAt - (p.deadline - this.holdMs)).sort((a, b) => a - b)
    const back = ps.filter(p => ['stopped', 'expired'].includes(p.status))
    return {
      now: this.now(), families: Object.keys(this.d.families).length, held: ps.length,
      stopped: times.length, returned: back.length - times.length, cents: back.reduce((s, p) => s + p.cents, 0),
      medianMs: times.length ? times[Math.floor(times.length / 2)] : null,
    }
  }
}
