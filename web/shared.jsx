import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { act, alertState, api, date, day, time, turnOnAlerts, usd, useApp, useTask } from './lib.jsx'
import { Button, Card, ErrorNote, Icon, LinkButton, PasskeyButton, Screen, Sheet } from './ui.jsx'

// Opens an event's screen once. After that it stays as a banner on home.
export function useOnce(events) {
  const nav = useNavigate()
  const next = events.find(e => { try { return e && !sessionStorage['seen-' + e.id] } catch { return false } })
  useEffect(() => { if (next) { sessionStorage['seen-' + next.id] = 1; nav(next.to) } }, [next?.id])
}

const STATUS = { sending: 'Checking', held: 'Held', deciding: 'Finishing', stopped: 'Stopped, money is back', expired: 'No answer, money is back', allowed: 'Allowed', paid: 'Paid', arrived: 'Arrived' }
export function Activity({ list, names, title = 'Activity', empty }) {
  const [all, setAll] = useState(false)
  return (
    <section>
      <h2>{title}</h2>
      {!list.length && <p className="small" style={{ marginTop: 8 }}>{empty}</p>}
      <ul className="rows">
        {list.slice(0, all ? 100 : 10).map(p => {
          const out = p.kind === 'out', gone = ['paid', 'allowed'].includes(p.status)
          return (
            <li key={p.id}>
              <Link className="row" to={`/hold/${p.id}`}>
                <span><b>{out ? p.payee.name : `${p.kind === 'extra' ? 'Extra money' : 'Allowance'} from ${names.guardian}`}</b><span className="small">{STATUS[p.status]}, {day(p.at)} {time(p.at)}</span></span>
                <span className="amt">{out ? (gone ? '−' : '') : '+'}{usd(p.cents)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      {!all && list.length > 10 && <button type="button" className="tlink" onClick={() => setAll(true)}>See all</button>}
    </section>
  )
}

export function AlertsCard({ why, onClose }) {
  const { data, refresh } = useApp(), t = useTask()
  const [sent, setSent] = useState('')
  const state = alertState()
  const test = () => t.run(async () => {
    setSent('Sending…')
    const { id } = await api('/push/test', {})
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 1000))
      if ((await api('/alerts/' + id)).delivered) return setSent('The alert reached this phone.')
    }
    setSent('No alert arrived yet. Keep this page open when you expect a payment.')
  })
  if (data.alertsOn && state === 'ready') {
    return <Card><h2><Icon name="bell" size={18} /> Alerts are on</h2><Button kind="secondary" busy={t.busy} onClick={test}>Send a test alert</Button><p className="small" role="status">{sent}</p><ErrorNote error={t.error} /></Card>
  }
  return (
    <Card>
      <h2>Turn on alerts</h2>
      <p>{why}</p>
      {state === 'ready' && <Button busy={t.busy} onClick={() => t.run(async () => { await turnOnAlerts(); await refresh() })}>Turn on alerts</Button>}
      {state === 'install' && <p>On iPhone, tap Share, then <b>Add to Home Screen</b>. Open Companion from there.</p>}
      {state === 'blocked' && <p>Alerts are blocked. Allow notifications for this site in your browser settings.</p>}
      {state === 'none' && <p><b>Keep this page open, or use another browser.</b></p>}
      <ErrorNote error={t.error} />
      {onClose && <button type="button" className="tlink" onClick={onClose}>Not now</button>}
    </Card>
  )
}

export function Details() {
  const { data, refresh } = useApp(), f = data.family, student = data.me.role === 'student', nav = useNavigate()
  const t = useTask(), out = useTask(), [shown, setShown] = useState(!student), [leaving, setLeaving] = useState(false), [net, setNet] = useState(null)
  const last = data.activity.slice(0, 5)
  return (
    <Screen title="Details" back={student ? '/student' : '/guardian'} tint={!student}>
      <AlertsCard why={student ? `So you see when ${f.guardian} answers.` : `So you know when ${f.student} needs an answer.`} />
      {student ? (
        <details><summary>Family rules</summary><div>
          {f.rules ? <>
            <p>{usd(f.rules.weekly)} arrives every week.</p><p>Payments above {usd(f.rules.limit)} wait for {f.guardian}.</p><p>Payments to anyone new wait for {f.guardian}.</p>
            <p className="small">Approved by {f.guardian} on {date(f.rules.at)}. Only {f.guardian} can change them.</p>
          </> : <p>{f.guardian} hasn’t set the rules yet.</p>}
        </div></details>
      ) : <LinkButton kind="secondary" to="/guardian/rules">Family rules</LinkButton>}
      <details><summary>Safety options explained</summary><div>
        {shown ? <>
          <p><b>Get help from family.</b> Pauses all payments and alerts {f.guardian}. Only {f.guardian} can lift the pause.</p>
          <p><b>“I can’t talk freely”.</b> {student ? 'You' : f.student} can choose this when answering a check. The phone looks the same as after a normal answer. Payments are paused, and {student ? f.guardian : 'you'} can see why.</p>
        </> : <>
          <p>Confirm it’s you to read this.</p>
          <PasskeyButton busy={t.busy} onClick={() => t.run(async () => { await act('safety.show'); setShown(true) })}>Show</PasskeyButton>
          <ErrorNote error={t.error} />
        </>}
      </div></details>
      <details><summary>What Companion can’t do</summary><div>
        <p>It doesn’t protect your bank account or cards.</p>
        <p>It can’t stop gift cards or wires bought elsewhere.</p>
        <p>A check proves which phone answered, not that the person is safe.</p>
        <p>Warnings from other families never block a payment by themselves.</p>
      </div></details>
      <details onToggle={e => { if (e.target.open && !net) api('/network').then(setNet, () => setNet({ nodes: {} })) }}><summary>How it works</summary><div>
        <p>Money moves on Fiber Network, a payment channel network on Nervos CKB. This copy uses the CKB test network.</p>
        <p>A held payment is a Fiber hold invoice. The money is locked on the way, and the person can’t claim it. “Allow” releases the key. “Stop it”, or no answer, cancels the lock and the money returns.</p>
        <p>If our server stops working, the lock ends by itself after about a day and a half, and the money returns.</p>
        <p>This is test money. $1 on screen is {net?.ckbPerUsd ?? 1} test CKB. It has no value.</p>
        <p>In this version, Companion runs the Fiber nodes and keeps each family’s balance. You have to trust us not to misuse them.</p>
        <p>You can send for 15 minutes after confirming it’s you. Family decisions always need a fresh passkey.</p>
        {net && Object.entries(net.nodes).map(([k, n]) => <p key={k} className="proof">{k} node: {n.online ? `online, ${n.channels.length} channel(s)` : 'offline'}<br />{n.pubkey}</p>)}
        {last.map(p => <p key={p.id} className="proof">{usd(p.cents)} {p.status}: {p.hash}</p>)}
      </div></details>
      <LinkButton kind="secondary" to="/network">Families protected</LinkButton>
      <button type="button" className="tlink" onClick={() => setLeaving(true)}>Sign out of this phone</button>
      {leaving && (
        <Sheet title="Sign out of this phone?" onClose={() => setLeaving(false)}>
          <p>Your family and money stay as they are. You’ll need your passkey to come back.</p>
          <Button onClick={() => setLeaving(false)}>Stay signed in</Button>
          <Button kind="secondary" busy={out.busy} onClick={() => out.run(async () => { await api('/logout', {}); await refresh(); nav('/onboard', { replace: true }) })}>Sign out</Button>
          <ErrorNote error={out.error} />
        </Sheet>
      )}
    </Screen>
  )
}

export function Families() {
  const [s, set] = useState(null)
  useEffect(() => { api('/stats').then(set, () => set({})) }, [])
  const n = v => v == null ? '—' : v
  const items = s && [
    [n(s.families), 'families'], [n(s.held), 'payments held'], [n(s.stopped), 'stopped by a parent'], [n(s.returned), 'returned, no answer'],
    [s.cents == null ? '—' : usd(s.cents), 'returned to students'], [s.medianMs == null ? '—' : s.medianMs < 60_000 ? `${Math.round(s.medianMs / 1000)} sec` : `${Math.round(s.medianMs / 60_000)} min`, 'median time to stop'],
  ]
  return (
    <Screen title="Families protected" back="/app">
      <Card tone="held"><p><b>Test network. These are test families.</b></p></Card>
      {items && <div className="stats">{items.map(([v, l]) => <Card key={l}><p className="amount-s">{v}</p><p className="small">{l}</p></Card>)}</div>}
      {s?.now && <p className="small">Counted by the Companion server at {time(s.now)}.</p>}
      {s && !s.now && <p className="small">We can’t reach the server, so there are no numbers to show.</p>}
    </Screen>
  )
}
