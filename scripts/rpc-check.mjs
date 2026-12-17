// Checks every invoice call the app makes, without needing any funds.
import { FiberNodes, newSecret } from '../server/fiber.mjs'
const f = new FiberNodes(), s = newSecret(), d = newSecret()
let bad = 0
const check = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', n, x); if (!ok) bad++ }
const t = async (n, fn) => { try { check(n, ...[].concat(await fn())) } catch (e) { check(n, false, e.message) } }
await t('unknown payment is reported as not seen', async () => [await f.paymentStatus('student', s.hash) === null])
await t('hold invoice is created and open', async () => { const i = await f.invoice('payee', { cents: 500, hash: s.hash, description: 'Test' }); return [await f.invoiceStatus('payee', s.hash) === 'Open', i.slice(0, 24)] })
await t('hold invoice can be cancelled', async () => { await f.cancel('payee', s.hash); return [await f.invoiceStatus('payee', s.hash) === 'Cancelled'] })
await t('direct invoice uses our payment hash', async () => { await f.invoice('student', { cents: 2000, preimage: d.preimage, description: 'Test' }); return [await f.invoiceStatus('student', d.hash) === 'Open'] })
await t('paying without a channel fails cleanly', async () => { const i = await f.invoice('payee', { cents: 100, preimage: newSecret().preimage, description: 'Test' }); try { await f.pay('student', i); return [false, 'accepted'] } catch (e) { return [!/timeout|abort|fetch failed/i.test(e.message), e.message.slice(0, 160)] } })
process.exit(bad ? 1 : 0)
