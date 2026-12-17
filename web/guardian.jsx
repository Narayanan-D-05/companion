import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { act, api, clock, date, day, time, usd, useApp, useTask } from './lib.jsx'
import { Banner, Button, Card, Countdown, ErrorNote, FamilyLine, Field, LinkButton, PasskeyButton, Screen, Seal, Sheet } from './ui.jsx'
import { Activity, AlertsCard, useOnce } from './shared.jsx'
import { videoUrl } from './student.jsx'

// The first situation that applies decides what the parent sees.
function Status() {
  const { data, offline, at, refresh } = useApp(), f = data.family, a = f.student, held = data.holds.find(h => h.status === 'held')
  const go = (to, title, text, action) => <Link className="card held status" to={to}><h2>{title}</h2><p>{text}</p><b>{action}</b></Link>
  if (f.pause?.kind === 'sos') return go('/guardian/frozen', `${a} needs you`, `${a} asked for help at ${time(f.pause.at)}. Payments are paused.`, 'Open')
  if (f.pause) return go('/guardian/frozen', 'Payments are paused', `${a} paused them from their phone.`, 'Open')
  if (held) return go(`/hold/${held.id}`, `${a} needs an answer`, <Countdown deadline={held.deadline}>{t => `${usd(held.cents)} to ${held.payee.name}. ${t} left.`}</Countdown>, 'Open')
  if (f.check?.status === 'waiting') return go('/guardian/check', `Checking on ${a}`, 'No answer yet.', 'Open')
  if (offline) return <Card tone="quiet status"><h2>We can’t check right now</h2><p>Last updated {time(at)}.</p><Button kind="secondary" onClick={refresh}>Try again</Button></Card>
  if (data.holds.length) return <Card tone="quiet status"><h2>Finishing a payment</h2><p>Your answer is being carried out.</p></Card>
  return <Card tone="status"><h2>All good</h2><p>Nothing is waiting for you.</p></Card>
}

export function GuardianHome() {
  const { data, now, refresh } = useApp(), f = data.family, saved = useLocation().state?.saved, nav = useNavigate()
  const t = useTask(), [extra, setExtra] = useState(false)
  const waiting = data.holds.filter(h => h.status === 'held')
  useOnce([f.pause && { id: 'p' + f.pause.at, to: '/guardian/frozen' }, ...waiting.map(h => ({ id: h.id, to: `/hold/${h.id}` }))])
  const check = () => t.run(async () => { await api('/check', {}); await refresh(); nav('/guardian/check') })
  return (
    <Screen title="Home" hideTitle tint right={<Link className="tlink" to="/details">Details</Link>}>
      {saved && <Banner good>{saved}</Banner>}
      <Status />
      {waiting.length > (f.pause ? 0 : 1) && <section><h2>Waiting for you</h2><ul className="rows">{waiting.map(h => <li key={h.id}><Link className="row" to={`/hold/${h.id}`}><b>{h.payee.name}</b><span className="amt">{usd(h.cents)}<br /><span className="small"><Countdown deadline={h.deadline} /></span></span></Link></li>)}</ul></section>}
      {!data.alertsOn && <AlertsCard why={`So you know when ${f.student} needs an answer.`} />}
      <FamilyLine a={f.student} b={f.guardian}>{f.student} has {usd(f.balance)} available</FamilyLine>
      <Button busy={t.busy} onClick={check}>Check on {f.student}</Button>
      <ErrorNote error={t.error} />
      <p className="small center">Got a worrying call? Check before you send any money.</p>
      <Card>
        <div className="between"><h2>Every week</h2><p className="amount-s">{usd(f.rules.weekly)}</p></div>
        <p className="small">{f.pause ? 'Waiting while payments are paused' : `Next: ${day(f.nextAllowanceAt)}`}</p>
        {f.rules.until - now() < 30 * 86_400_000 && <Link className="tlink" to="/guardian/rules">Your family rules end on {date(f.rules.until)}. Renew</Link>}
        <Button kind="secondary" onClick={() => setExtra(true)}>Send extra money</Button>
        <LinkButton kind="secondary" to="/guardian/rules">Family rules</LinkButton>
      </Card>
      <Activity title="Recent" list={data.activity} names={f} empty="Nothing yet. The first allowance will show up here." />
      {extra && <Extra onClose={() => setExtra(false)} />}
    </Screen>
  )
}

function Extra({ onClose }) {
  const { data, refresh } = useApp(), f = data.family, t = useTask()
  const [amount, setAmount] = useState(String(f.rules.weekly / 100)), [done, setDone] = useState(null)
  const send = () => t.run(async () => { setDone(await act('money.extra', { amount })); refresh() })
  if (done) {
    return (
      <Sheet title={done.status === 'arrived' ? `${f.student} has the ${usd(done.cents)}` : 'This is on its way'} onClose={onClose}>
        <p role="status">{done.status === 'arrived' ? `It arrived at ${time(done.doneAt)}.` : 'We’re checking whether it arrived. Don’t send it again yet.'}</p>
        <Button onClick={onClose}>Done</Button>
      </Sheet>
    )
  }
  return (
    <Sheet title="Send extra money" onClose={onClose}>
      <Field label="Amount" prefix="$" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ''))} error={t.error?.code === 'amount' && t.error.message} />
      <PasskeyButton busy={t.busy} onClick={send}>Send {Number(amount) > 0 ? usd(Math.round(amount * 100)) : ''}</PasskeyButton>
      {t.error?.code !== 'amount' && <ErrorNote error={t.error} />}
      <Button kind="secondary" disabled={t.busy} onClick={onClose}>Cancel</Button>
    </Sheet>
  )
}

export function CheckResult() {
  const { data, now, refresh } = useApp(), f = data.family, t = useTask(), c = f.check, a = f.student
  const ask = () => t.run(async () => { await api('/check', {}); await refresh() })
  const video = <a className="btn primary" href={videoUrl(f.video)} target="_blank" rel="noreferrer">Video call {a}</a>
  if (c?.status === 'quiet') return <Navigate to={f.pause ? '/guardian/frozen' : '/guardian'} replace />
  if (c?.status === 'answered') {
    const ago = Math.round((now() - c.answeredAt) / 60_000)
    return (
      <Screen key="yes" title={`${a}’s phone answered ${ago < 1 ? 'just now' : `at ${time(c.answeredAt)}`}`} tint back="/guardian">
        <Card><Seal>Signed by {a} at {time(c.answeredAt)}</Seal><p>They used their own passkey on their own phone.</p></Card>
        <Card tone="held"><p><b>This doesn’t prove they’re safe. Call them on video too.</b></p></Card>
        {video}
        <Button kind="secondary" busy={t.busy} onClick={ask}>Ask again</Button>
        <ErrorNote error={t.error} />
      </Screen>
    )
  }
  const waited = c ? now() - c.at : 0
  return (
    <Screen key="wait" title={c ? `Checking on ${a}…` : `Check on ${a}`} tint back="/guardian">
      {c && <><p className="lead">We asked {a} to answer on their phone.</p><FamilyLine a={a} b={f.guardian} waiting>Waiting for {a}, <span className="tnum">{clock(waited)}</span></FamilyLine></>}
      <Card tone="held"><p><b>Don’t send money to anyone until {a} answers.</b></p></Card>
      {waited > 120_000 && <p role="status">No answer yet. Call them another way.</p>}
      {(!c || waited > 120_000) && <Button busy={t.busy} onClick={ask}>{c ? 'Ask again' : `Check on ${a}`}</Button>}
      {t.error && <ErrorNote error={{ message: 'We couldn’t reach the server. Try again.' }} />}
    </Screen>
  )
}

export function Frozen() {
  const { data, refresh } = useApp(), f = data.family, a = f.student, t = useTask(), [ask, setAsk] = useState(false), nav = useNavigate()
  if (!f.pause) return <Navigate to="/guardian" replace />
  const sos = f.pause.kind === 'sos'
  const lift = () => t.run(async () => { await act('pause.lift'); nav('/guardian', { replace: true, state: { saved: 'Payments are working again.' } }); refresh() })
  return (
    <Screen title={sos ? `${a} asked for help` : `${a} paused payments`} tint back="/guardian">
      <p className="lead">{sos ? 'Asked' : 'Paused'} at {time(f.pause.at)}.{!sos && ` ${a} told us they can’t talk freely.`}</p>
      {f.pause.want && <Card tone="held"><p>The caller wants: <b>{f.pause.want}</b></p></Card>}
      <a className="btn primary big" href={videoUrl(f.video)} target="_blank" rel="noreferrer">Video call {a}</a>
      <Card><p><b>Talk to them first.</b> Someone may be watching their screen.</p><p>Nothing can leave while this is paused, including rent.</p></Card>
      <div className="push stack"><PasskeyButton onClick={() => setAsk(true)}>Lift the pause</PasskeyButton></div>
      {ask && (
        <Sheet title={`Have you spoken to ${a}?`} onClose={() => setAsk(false)}>
          <Button disabled={t.busy} onClick={() => setAsk(false)}>Not yet</Button>
          <PasskeyButton busy={t.busy} onClick={lift}>Yes, lift the pause</PasskeyButton>
          <ErrorNote error={t.error} />
        </Sheet>
      )}
    </Screen>
  )
}
