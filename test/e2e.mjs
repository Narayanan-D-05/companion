// All six journeys in real Chrome, with one virtual passkey device per person.
// Uses the running Fiber testnet nodes: npm run nodes, then node test/e2e.mjs
// BASE_URL=https://... runs the main journeys against a copy that is already online
import { chromium } from 'playwright-core'
import { AxeBuilder } from '@axe-core/playwright'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const VIDEO = !!process.env.E2E_VIDEO
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companion-')), shots = path.resolve(process.env.SHOTS || path.join(tmp, 'shots'))
fs.mkdirSync(shots, { recursive: true })
let failed = 0, passed = 0
const ok = (name, v, extra = '') => { v ? passed++ : failed++; console.log(v ? 'PASS' : 'FAIL', name, v ? '' : extra) }
const kids = []
async function server(port, env = {}) {
  if (process.env.BASE_URL && !env.HOLD_MINUTES) return process.env.BASE_URL
  const base = `http://localhost:${port}`
  const kid = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: port, ORIGIN: base, DATA_FILE: path.join(tmp, port + '.json'), ...env }, stdio: ['ignore', 'pipe', 'inherit'] })
  kids.push(kid)
  let log = ''
  kid.stdout.on('data', d => { log += d; if (process.env.DEBUG) process.stdout.write(d) })
  for (let i = 0; i < 50 && !log.includes('http'); i++) await new Promise(r => setTimeout(r, 100))
  return base
}
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
async function phone(who) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...(VIDEO ? { recordVideo: { dir: shots, size: { width: 390, height: 844 } } } : {}) })
  const page = await ctx.newPage()
  page.setDefaultTimeout(45_000)
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
  page.on('pageerror', e => errors.push(`${who}: ${e.message}`))
  return { page, ctx, cdp, authenticatorId }
}
const btn = (p, name) => p.getByRole('button', { name }).first().click()
const link = (p, name) => p.getByRole('link', { name }).first().click()
const see = (p, t, timeout) => p.getByText(t).first().waitFor({ timeout }).then(() => true, () => false)
const title = (p, t, timeout) => p.getByRole('heading', { level: 1, name: t }).waitFor({ timeout }).then(() => true, () => false)
const shot = (p, n) => p.waitForTimeout(350).then(() => p.screenshot({ path: path.join(shots, n + '.png') }))
async function scan(p, name) {
  await p.waitForTimeout(300)
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  const bad = r.violations.filter(v => ['serious', 'critical'].includes(v.impact))
  ok(`accessibility: ${name}`, !bad.length, bad.map(v => `${v.id}: ${v.nodes[0].target} ${v.nodes[0].failureSummary}`).join('\n'))
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  ok(`no sideways scroll: ${name}`, !wide)
}
async function family(base, { trusted = true, weekly } = {}) {
  const A = await phone('student'), K = await phone('parent'), a = A.page, k = K.page
  await a.goto(base + '/app'); await title(a, /Money from home/)
  await scan(a, 'welcome'); await shot(a, '01-welcome')
  await btn(a, /Create account/); ok('empty name is explained', await see(a, 'Enter your name.'))
  await a.getByLabel('Your name').fill('Arjun'); await btn(a, /Create account/)
  ok('student reaches the invite', await title(a, 'Invite your parent')); await shot(a, '02-invite')
  const wa = decodeURIComponent(await a.getByRole('link', { name: /WhatsApp/ }).getAttribute('href'))
  ok('invite uses the real name', wa.includes('Arjun wants you'))
  const url = wa.match(/https?:\S+$/)[0]
  await k.goto(url); ok('parent sees who invited them', await title(k, 'Arjun wants you as their Companion')); await scan(k, 'accept'); await shot(k, '03-accept')
  await k.getByLabel('Your name').fill('Kavya'); await k.getByLabel(/phone number/).fill('+91 98765 43210'); await btn(k, /^Accept/)
  ok('parent reaches the rules', await title(k, 'Set the family rules'))
  if (weekly) await k.getByLabel('Every week').fill(String(weekly))
  if (trusted) {
    await btn(k, 'Add a person'); await k.getByLabel('Their name').fill('Maple Apartments'); await k.getByLabel(/Phone number or email/).fill('rent@maple.com'); await btn(k, 'Add this person')
  }
  await scan(k, 'rules'); await shot(k, '04-rules')
  await btn(k, /^Approve/); ok('parent reaches home', await see(k, 'Your rules are set.'))
  ok('allowance arrives', await see(a, /^Arrived/, 45_000))
  return { A, K, a, k, url }
}
async function sendNew(a, amount, reason, who = 'Officer Mark', contact = '+1 555 010 0142') {
  await a.goto(new URL('/student/send', a.url()).href)
  await btn(a, 'Someone new'); await a.getByLabel('Their name').fill(who); await a.getByLabel(/Phone number or email/).fill(contact)
  await a.getByLabel('Amount').fill(String(amount)); await a.getByLabel(/What’s this for/).fill(reason)
}

try {
  const base = await server(4881)
  const { A, K, a, k, url } = await family(base)
  // Normal week
  await shot(a, '05-student-home'); await scan(a, 'student home')
  ok('parent home says all good', await see(k, 'All good')); await shot(k, '06-parent-home'); await scan(k, 'parent home')
  await link(a, 'Send money'); await btn(a, 'Maple Apartments'); await a.getByLabel('Amount').fill('20'); await a.getByLabel(/What’s this for/).fill('Rent')
  ok('trusted payment is predicted', await see(a, 'This goes straight through.'))
  await btn(a, 'Send $20'); ok('trusted payment is paid with a receipt', await title(a, '$20 was sent to Maple Apartments')); await shot(a, '07-receipt')

  // Scam payment, stopped
  await sendNew(a, 100, 'immigration bond'); await btn(a, /^Yes$/); await a.getByLabel(/how many minutes/).fill('40')
  ok('new person is predicted as held', await see(a, /This person is new, so we’ll hold it/)); await scan(a, 'send'); await shot(a, '08-send')
  await a.getByRole('button', { name: 'Send $100' }).dblclick()
  ok('payment is held', await title(a, 'Held for safety')); await scan(a, 'student hold'); await shot(a, '09-student-hold')
  ok('student has no release control', await a.getByRole('button').count() === 0)
  ok('hold opens by itself for the parent', await title(k, 'Arjun needs an answer')); await shot(k, '10-parent-hold'); await scan(k, 'parent hold')
  ok('scam is named', await see(k, 'This looks like the fake officer scam'))
  const inView = await k.getByRole('button', { name: /Stop it/ }).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight })
  ok('Stop is visible without scrolling', inView)
  const clocks = await Promise.all([a, k].map(p => p.evaluate(() => [...document.querySelectorAll('.tnum')].map(e => e.textContent.match(/(\d+):(\d\d)/)).find(Boolean)).then(m => m[1] * 60 + +m[2])))
  ok('both phones show the same time left', Math.abs(clocks[0] - clocks[1]) <= 2, clocks.join())
  await btn(k, /Allow/); ok('allowing a likely scam asks again', await see(k, 'Have you spoken to Arjun about this?')); await shot(k, '11-confirm'); await scan(k, 'confirm')
  await k.keyboard.press('Escape')
  await btn(k, /Stop it/); ok('parent sees it stopped', await title(k, /You stopped this. Arjun has the \$100 back/))
  ok('student sees the money back', await title(a, /Kavya stopped this. \$100 is back/)); await shot(a, '12-stopped')
  await btn(k, /Warn other families/); ok('parent can warn others', await see(k, /Other families will be warned/)); await shot(k, '13-warned')
  await a.goto(base + '/student'); ok('balance is restored', await see(a, '$130.00')); ok('activity shows the stop', await see(a, /Stopped, money is back/))
  ok('home stays open after the hold', new URL(a.url()).pathname === '/student')

  // Allow someone genuine
  await sendNew(a, 10, 'dinner', 'Ravi', 'ravi@example.com'); await btn(a, 'Send $10'); await title(a, 'Held for safety')
  await title(k, 'Arjun needs an answer').then(async v => { if (!v) { await k.goto(base + '/guardian'); await see(k, 'Arjun needs an answer') } })
  await k.goto(a.url()); await btn(k, /Allow/); ok('allow sends the money', await title(a, /Kavya allowed this. \$10 was sent/))

  // Cancelled passkey keeps the form
  await k.goto(base + '/guardian'); await btn(k, 'Send extra money'); await k.getByLabel('Amount').fill('25')
  await K.cdp.send('WebAuthn.setUserVerified', { authenticatorId: K.authenticatorId, isUserVerified: false })
  await btn(k, /^Send \$25/); ok('a cancelled passkey is explained', await see(k, /was cancelled. Nothing was sent/, 70_000)); ok('the amount is kept', await k.getByLabel('Amount').inputValue() === '25')
  await K.cdp.send('WebAuthn.setUserVerified', { authenticatorId: K.authenticatorId, isUserVerified: true })
  await btn(k, /^Send \$25/); ok('extra money arrives', await see(k, 'Arjun has the $25')); await btn(k, 'Done')

  // Cloned voice: check
  await a.goto(base + '/student'); await btn(k, 'Check on Arjun')
  ok('parent is told not to send money', await see(k, /Don’t send money to anyone until Arjun answers/)); await shot(k, '14-checking'); await scan(k, 'checking')
  ok('the check opens on the student’s phone', await title(a, 'Kavya is checking on you')); await shot(a, '15-check'); await scan(a, 'check')
  const before = await a.locator('main').innerText()
  await btn(a, /^Answer/); ok('answer is sent', await title(a, 'Answer sent')); const normal = await a.locator('main').innerText()
  ok('parent sees the answer', await title(k, /Arjun’s phone answered just now/)); ok('the limit is stated', await see(k, /This doesn’t prove they’re safe/)); await shot(k, '16-answered')
  // Quiet signal
  await a.goto(base + '/student'); await btn(k, 'Ask again'); await title(a, 'Kavya is checking on you')
  ok('check screen is the same each time', await a.locator('main').innerText() === before)
  await btn(a, 'I can’t talk freely'); await title(a, 'Answer sent')
  ok('quiet answer looks identical', await a.locator('main').innerText() === normal)
  ok('parent is told quietly', await title(k, 'Arjun paused payments')); await shot(k, '17-quiet'); await scan(k, 'paused')
  await k.goto(base + '/guardian'); ok('never "All good" while paused', !(await k.getByText('All good').count()) && await see(k, 'Payments are paused'))
  await k.goto(base + '/guardian/frozen'); await btn(k, /Lift the pause/); await btn(k, /Yes, lift/); ok('only the parent lifts it', await see(k, 'Payments are working again.'))

  // SOS
  await a.goto(base + '/student'); await link(a, 'Get help from family')
  ok('SOS reaches the parent', await title(k, 'Arjun asked for help')); ok('student is told only once it was seen', await title(a, 'Kavya has been told')); await shot(a, '18-sos'); await scan(a, 'sos')
  await btn(a, 'Gift cards'); ok('parent sees what the caller wants', await see(k, 'Gift cards')); await shot(k, '19-parent-sos')
  await btn(k, /Lift the pause/); await btn(k, /Yes, lift/); await see(k, 'Payments are working again.')

  // Rules, sign-in, details
  await k.goto(base + '/guardian/rules'); await k.getByLabel('Ask me above').fill('15'); ok('changes are listed', await see(k, 'Ask me above: $1,000 → $15')); await btn(k, /Save changes/); ok('rules are changed', await see(k, 'Your changes are saved.'))
  await a.goto(base + '/student/send'); await btn(a, 'Maple Apartments'); await a.getByLabel('Amount').fill('16'); ok('over the limit is predicted', await see(a, /over Kavya’s \$15 limit/))
  await k.goto(base + '/details'); await title(k, 'Details'); await scan(k, 'details'); await shot(k, '20-details')
  await k.getByRole('button', { name: 'Sign out of this phone' }).click(); await k.getByRole('button', { name: 'Sign out', exact: true }).click(); await title(k, /Money from home/)
  await k.goto(url); ok('a used link offers sign in', await title(k, 'This family is already set up'))
  await k.goto(base + '/app'); await btn(k, 'I already use Companion'); ok('a returning parent lands on their own home', await k.waitForURL('**/guardian').then(() => true, () => false))
  await k.goto(base + '/hold/nope'); ok('an unknown link shows nothing', await title(k, 'This link is for another family'))
  await a.goto(base + '/network'); await see(a, 'These are test families'); await scan(a, 'families'); await shot(a, '21-families')
  await a.setViewportSize({ width: 320, height: 640 })
  for (const p of ['/student', '/student/send', '/details', '/']) { await a.goto(base + p); await a.waitForTimeout(700); ok(`fits 320 px: ${p}`, await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) }
  await a.setViewportSize({ width: 390, height: 844 }); await a.goto(base + '/'); await scan(a, 'landing'); await shot(a, '22-landing-phone')
  const pill = await a.getByText('Test version. No real money.').first().evaluate(e => e.getBoundingClientRect().bottom <= innerHeight); ok('test notice is in the first view', pill)
  await a.setViewportSize({ width: 1280, height: 800 }); await a.waitForTimeout(400); await a.screenshot({ path: path.join(shots, '23-landing-wide.png') })
  await A.ctx.close(); await K.ctx.close()

  // No answer
  const b2 = await server(4882, { HOLD_MINUTES: '0.25' })
  const g = await family(b2, { trusted: false })
  await sendNew(g.a, 30, 'parcel fee'); await btn(g.a, 'Send $30'); await title(g.a, 'Held for safety')
  ok('no answer returns the money', await title(g.a, /Nobody answered, so \$30 is back/, 60_000)); ok('parent sees that too', await title(g.k, /Time ran out, so Arjun has the \$30 back/))
  await g.A.ctx.close(); await g.K.ctx.close()
} catch (e) { ok('run finished', false, e.stack) }
ok('no page errors', !errors.length, errors.join('\n'))
console.log(`\n${passed} passed, ${failed} failed. Fiber testnet. Screenshots: ${shots}`)
await browser.close(); kids.forEach(x => x.kill()); process.exit(failed ? 1 : 0)
