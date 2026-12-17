import test from 'node:test'
import assert from 'node:assert/strict'
import { Companion, Store, classify, explain, normaliseContact, DAY } from '../server/core.mjs'
import { FakeFiber } from './fake-fiber.mjs'

async function setup(fiber = new FakeFiber()) {
  const clock = { t: 1_800_000_000_000 }, alerts = []
  const c = new Companion({ store: new Store(null), fiber, now: () => clock.t, notify: a => { alerts.push(a) } })
  const arjun = c.addUser({ name: 'Arjun', role: 'student' })
  const kavya = c.acceptInvite(arjun.invite, { name: 'Kavya', phone: '+91 98765 43210' })
  c.setRules(kavya, { weekly: 150, limit: 1000, trusted: [{ name: 'Maple Apartments', contact: 'rent@maple.com' }] })
  const until = async ok => { for (let i = 0; i < 50 && !ok(); i++) { await c.tick(); await new Promise(r => setTimeout(r, 1)) } assert.ok(ok()) }
  const f = c.family(arjun)
  await until(() => f.balance > 0)
  return { c, f, arjun, kavya, clock, alerts, until }
}
const scam = { name: 'Officer Mark', contact: '+1 555 010 0142', amount: 100, reason: 'immigration bond', requestId: 'r1' }

test('hold rules follow the order in the PRD', () => {
  const b = { paused: false, trusted: false, cents: 1, limit: 10, reported: false, checkWaiting: false }
  assert.equal(classify({ ...b, paused: true, trusted: true }).reason, 'paused')
  assert.deepEqual(classify({ ...b, trusted: true, cents: 11 }), { hold: true, reason: 'limit' })
  assert.deepEqual(classify({ ...b, trusted: true, cents: 10, reported: true, checkWaiting: true }), { hold: false, reason: 'trusted' })
  assert.equal(classify({ ...b, reported: true, checkWaiting: true }).reason, 'reported')
  assert.equal(classify({ ...b, checkWaiting: true }).reason, 'check')
  assert.deepEqual(classify(b), { hold: true, reason: 'new' })
})
test('the allowance pays once per week', async () => {
  const { c, f, clock, until } = await setup()
  await Promise.all([c.tick(), c.tick()]); await c.tick()
  assert.equal(f.balance, 15000)
  clock.t += 7 * DAY
  await until(() => f.balance === 30000)
  await Promise.all([c.tick(), c.tick()]); await c.tick()
  assert.equal(f.balance, 30000)
})
test('a trusted person within the limit is paid at once', async () => {
  const { c, f, arjun } = await setup()
  const p = await c.send(arjun, { trustedId: f.trusted[0].id, amount: 90, reason: 'Rent', requestId: 'a' })
  assert.equal(p.status, 'paid'); assert.equal(f.balance, 6000)
})
test('a new person is held, and stop returns the money', async () => {
  const { c, f, arjun, kavya, alerts } = await setup()
  const p = await c.send(arjun, scam)
  assert.equal(p.status, 'held'); assert.equal(f.balance, 5000)
  assert.ok(alerts.some(a => a.kind === 'held' && a.userId === kavya.id))
  assert.equal((await c.decide(kavya, p.id, 'stop')).status, 'stopped')
  assert.equal(f.balance, 15000)
  await assert.rejects(c.decide(kavya, p.id, 'allow'), /already decided/)
})
test('allow pays the person', async () => {
  const { c, f, arjun, kavya } = await setup()
  const p = await c.send(arjun, scam)
  assert.equal((await c.decide(kavya, p.id, 'allow')).status, 'allowed'); assert.equal(f.balance, 5000)
})
test('silence returns the money, and a late answer is refused', async () => {
  const { c, f, arjun, kavya, clock, until } = await setup()
  const p = await c.send(arjun, scam)
  clock.t += 30 * 60_000
  await assert.rejects(c.decide(kavya, p.id, 'allow'), /Time ran out/)
  await until(() => c.d.payments[p.id].status === 'expired')
  assert.equal(f.balance, 15000)
})
test('the student cannot decide, set rules or lift a pause', async () => {
  const { c, arjun } = await setup()
  const p = await c.send(arjun, scam)
  await assert.rejects(c.decide(arjun, p.id, 'allow'))
  assert.throws(() => c.setRules(arjun, {})); assert.throws(() => c.unpause(arjun))
})
test('a repeated request never sends twice', async () => {
  const { c, f, arjun } = await setup()
  const [a, b] = await Promise.all([c.send(arjun, scam), c.send(arjun, scam)])
  assert.equal(a.id, b.id); assert.equal(f.balance, 5000)
})
test('nobody can spend more than the balance', async () => {
  const { c, arjun } = await setup()
  await assert.rejects(c.send(arjun, { ...scam, amount: 151 }), /You have \$150/)
})
test('a pause holds trusted payments and blocks allow', async () => {
  const { c, f, arjun, kavya } = await setup()
  c.sos(arjun)
  const p = await c.send(arjun, { trustedId: f.trusted[0].id, amount: 10, reason: 'Rent', requestId: 'b' })
  assert.equal(p.holdReason, 'paused')
  await assert.rejects(c.decide(kavya, p.id, 'allow'), /paused/)
  c.unpause(kavya)
  assert.equal((await c.decide(kavya, p.id, 'allow')).status, 'allowed')
})
test('the quiet signal is never sent to the student’s phone', async () => {
  const { c, arjun, kavya } = await setup()
  c.askCheck(kavya); c.answerCheck(arjun, true)
  assert.ok(!JSON.stringify(c.state(arjun)).includes('quiet'))
  assert.equal(c.state(kavya).family.pause.kind, 'quiet')
})
test('"told" needs a delivered or seen alert', async () => {
  const { c, arjun, kavya } = await setup()
  c.sos(arjun); assert.equal(c.state(arjun).family.pause.told, false)
  c.seen(kavya); assert.equal(c.state(arjun).family.pause.told, true)
})
test('reports warn other families, and families cannot see each other', async () => {
  const { c, arjun, kavya, until } = await setup()
  const p = await c.send(arjun, scam); await c.decide(kavya, p.id, 'stop'); c.report(kavya, p.id)
  const s2 = c.addUser({ name: 'Meera', role: 'student' }), g2 = c.acceptInvite(s2.invite, { name: 'Ravi' })
  c.setRules(g2, { weekly: 200, limit: 100, trusted: [] })
  await until(() => c.family(s2).balance > 0)
  const q = await c.send(s2, scam)
  assert.equal(q.holdReason, 'reported'); assert.equal(c.view(c.d.payments[q.id], g2).reports, 1)
  assert.throws(() => c.payment(kavya, q.id), /another family/)
})
test('a decision interrupted by a crash is finished later', async () => {
  const { c, f, arjun } = await setup()
  const p = await c.send(arjun, scam)
  Object.assign(c.d.payments[p.id], { status: 'deciding', want: 'stop', decidedAt: c.now() })
  await c.tick()
  assert.equal(c.d.payments[p.id].status, 'stopped'); assert.equal(f.balance, 15000)
})
test('a lost connection keeps the money reserved, then holds it once', async () => {
  const fiber = new FakeFiber(), { c, f, arjun } = await setup(fiber)
  const status = fiber.paymentStatus.bind(fiber)
  fiber.paymentStatus = async () => { throw new Error('fetch failed') }
  const p = await c.send(arjun, scam)
  assert.equal(p.status, 'sending'); assert.equal(f.balance, 5000)
  fiber.paymentStatus = status
  await c.tick()
  assert.equal(c.d.payments[p.id].status, 'held'); assert.equal(f.balance, 5000)
})
test('contacts need a country code, and scams are named by fixed rules', () => {
  assert.throws(() => normaliseContact('98765 43210'), /country code/)
  assert.equal(explain({ payee: { name: 'Officer Mark' }, reason: 'bond' }).label, 'fake officer scam')
  assert.equal(explain({ payee: { name: 'Ravi' }, reason: 'dinner' }), null)
})
test('test money is capped, so one family cannot drain the channels', async () => {
  const { c, f, kavya } = await setup()
  await assert.rejects(c.sendExtra(kavya, { amount: 2001 }), /up to \$2,000/)
  await c.sendExtra(kavya, { amount: 2000 }); await c.sendExtra(kavya, { amount: 2000 })
  await assert.rejects(c.sendExtra(kavya, { amount: 2000 }), /up to \$5,000/)
  assert.equal(f.balance, 415000)
  assert.throws(() => c.setRules(kavya, { weekly: 2001, limit: 10 }), /up to \$2,000/)
})
