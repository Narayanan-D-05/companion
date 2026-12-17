// Proves the money rules on real channels: allowance, hold, stop, allow, direct pay.
import { FiberNodes, newSecret } from '../server/fiber.mjs'
const f = new FiberNodes()
const chan = async () => (await f.info()).student.channels[0]
const side = async () => (await chan()).local
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const check = (name, ok, extra = '') => { console.log(ok ? 'PASS' : 'FAIL', name, extra); if (!ok) failed++ }
const timed = async fn => { const t = Date.now(); const r = await fn(); return [r, Date.now() - t] }

const a = newSecret()
const inv = await f.invoice('student', { cents: 2000, preimage: a.preimage, description: 'Allowance', feeRoom: true })
const b0 = await side()
let [ok, ms] = await timed(async () => f.waitPayment('family', await f.pay('family', inv), 'Success'))
await sleep(500)
check('allowance reaches the student', ok && Math.abs(await side() - b0 - 20.1) < 0.02, `${ms} ms`)

for (const verdict of ['stop', 'allow']) {
  const s = newSecret(), before = await side()
  const hold = await f.invoice('payee', { cents: 500, hash: s.hash, description: 'Held payment' });
  [ok, ms] = await timed(async () => { await f.pay('student', hold); return f.waitInvoice('payee', s.hash, 'Received') })
  check(`payment is held (${verdict})`, ok, `${ms} ms`)
  check('money is locked while held', (await chan()).locked >= 5, `${(await chan()).locked} locked of ${before}`)
  const greedy = await f.invoice('payee', { cents: Math.floor((before - 2) * 100), preimage: newSecret().preimage, description: 'Locked money' })
  check('locked money can’t be spent again', await f.pay('student', greedy).then(async h => !(await f.waitPayment('student', h, 'Success')), e => /insufficient|no path found/i.test(e.message)))
  check('sender sees it in flight', await f.paymentStatus('student', s.hash) === 'Inflight');
  [ok, ms] = await timed(async () => {
    if (verdict === 'stop') { await f.cancel('payee', s.hash); return f.waitPayment('student', s.hash, 'Failed') }
    await f.settle('payee', s.hash, s.preimage); return f.waitPayment('student', s.hash, 'Success')
  })
  check(`${verdict} completes`, ok, `${ms} ms`)
  await sleep(1000)
  const after = await side()
  check(verdict === 'stop' ? 'money is back with the student' : 'money left the student', verdict === 'stop' ? Math.abs(after - before) < 0.001 : after <= before - 5, `${before} -> ${after}`)
}
const d = newSecret()
const direct = await f.invoice('payee', { cents: 300, preimage: d.preimage, description: 'Rent' });
[ok, ms] = await timed(async () => f.waitPayment('student', await f.pay('student', direct), 'Success'))
check('trusted payment goes straight through', ok, `${ms} ms`)
process.exit(failed ? 1 : 0)
