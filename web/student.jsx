import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { act, api, day, FID, time, usd, useApp, useTask } from './lib.jsx'
import { Banner, Button, Card, Countdown, ErrorNote, FamilyLine, Field, Icon, LinkButton, PasskeyButton, Screen } from './ui.jsx'
import { Activity, AlertsCard, useOnce } from './shared.jsx'

export const videoUrl = room => `https://meet.ffmuc.net/${room}`

export function Home() {
  const { data, offline, at } = useApp(), f = data.family, joined = useLocation().state?.joined
  const [hideAlerts, setHide] = useState(() => { try { return !!localStorage.alertsAsked } catch { return true } })
  useOnce([f.check && { id: f.check.nonce, to: '/student/check' }, ...data.holds.filter(h => h.status === 'held').map(h => ({ id: h.id, to: `/hold/${h.id}` }))])
  const held = data.holds[0]
  return (
    <Screen title="Home" hideTitle right={<Link className="tlink" to="/details">Details</Link>}>
      {offline && <Banner>You’re offline. This was checked at {time(at)}.</Banner>}
      {joined && <Banner good>{f.guardian} joined your family.</Banner>}
      {f.check && <Banner to="/student/check" action="Answer">{f.guardian} is checking on you.</Banner>}
      {held?.status === 'held' && <Banner to={`/hold/${held.id}`} action="See"><Countdown deadline={held.deadline}>{t => `${usd(held.cents)} is held for safety. ${f.guardian} has ${t} to answer.`}</Countdown></Banner>}
      <Card>
        <p className="label">Available</p>
        <p className="amount">{usd(f.balance, true)}</p>
        {f.pause ? <p className="pill held">Payments are paused.</p>
          : f.rules ? <p className="small"><Icon name="down" size={14} /> Next: {day(f.nextAllowanceAt)}, {usd(f.rules.weekly)}</p>
            : <p className="small">{f.guardian} is setting the family rules.</p>}
      </Card>
      <LinkButton to="/student/send">Send money</LinkButton>
      <FamilyLine a={f.student} b={f.guardian}>{f.guardian} is your Companion</FamilyLine>
      {!hideAlerts && !data.alertsOn && <AlertsCard why={`So you see when ${f.guardian} answers.`} onClose={() => { setHide(true); try { localStorage.alertsAsked = 1 } catch { /* private mode */ } }} />}
      <Activity list={data.activity} names={f} empty="Nothing yet. Your first allowance will show up here." />
      {!!f.trusted.length && <section><h2>People you can pay</h2><ul className="rows">{f.trusted.map(t => <li key={t.id}><Link className="row" to="/student/send" state={{ to: t.id }}><b>{t.name}</b><Icon name="right" /></Link></li>)}</ul></section>}
      <LinkButton kind="secondary" to="/student/sos" state={{ go: true }}>Get help from family</LinkButton>
    </Screen>
  )
}

const WILL = (f) => ({
  paused: 'Payments are paused, so this will be held.', trusted: 'This goes straight through.',
  limit: `This is over ${f.guardian}’s ${usd(f.rules.limit)} limit, so it will be held.`,
  reported: `Another family has reported this person, so we’ll hold it and ask ${f.guardian} first.`,
  check: `${f.guardian} is waiting for you to answer a check, so this will be held.`,
  new: `This person is new, so we’ll hold it and ask ${f.guardian} first.`,
})
export function Send() {
  const { data, refresh } = useApp(), f = data.family, nav = useNavigate(), t = useTask()
  const [to, setTo] = useState(useLocation().state?.to || (f.trusted.length ? '' : 'new'))
  const [v, set] = useState({ name: '', contact: '', amount: '', reason: '', onCall: null, callMins: '' })
  const [will, setWill] = useState(null), [checking, setChecking] = useState(false)
  const requestId = useRef(crypto.randomUUID())
  const on = k => e => set({ ...v, [k]: e.target.value })
  const body = { ...(to === 'new' ? { name: v.name, contact: v.contact } : { trustedId: to }), amount: v.amount }

  // The server answers with the same rules it will use when sending.
  useEffect(() => {
    let live = true
    const ready = to && Number(v.amount) > 0 && (to !== 'new' || (v.name.trim() && v.contact.trim().length > 6))
    if (!ready) { setWill(null); return }
    const x = setTimeout(() => api('/preview', body).then(r => live && setWill(r.reason), () => live && setWill(null)), 300)
    return () => { live = false; clearTimeout(x) }
  }, [to, v.name, v.contact, v.amount, !!f.pause, f.check?.nonce, f.rules?.at])

  const send = () => t.run(async () => {
    if (!to) throw { code: 'to', message: 'Choose who to pay.' }
    const full = { ...body, reason: v.reason, onCall: v.onCall, callMins: v.callMins, requestId: requestId.current }
    const post = async () => {
      for (let tries = 0; ; tries++) {
        // The same request id means a repeat can never pay twice.
        try { return await api('/send', full) } catch (e) {
          if (e.code !== 'offline') throw e
          setChecking(true)
          if (tries === 4) throw { code: 'lost', message: 'We couldn’t confirm this yet. Press send to check again. It won’t be sent twice.' }
          await new Promise(r => setTimeout(r, 2000))
        }
      }
    }
    try {
      const p = await post().catch(async e => {
        if (e.code !== 'need_passkey') throw e
        await act('session.send')
        return post()
      })
      try { sessionStorage['seen-' + p.id] = 1 } catch { /* private mode */ }
      await refresh()
      nav(`/hold/${p.id}`, { replace: true })
    } finally { setChecking(false) }
  })
  const bad = k => t.error?.code === k && t.error.message
  const inline = ['to', 'name', 'contact', 'amount', 'reason'].includes(t.error?.code)
  if (!f.rules) return <Screen title="Send money" back="/student"><Card tone="quiet"><p>{f.guardian} needs to set the family rules first.</p></Card></Screen>
  if (f.balance <= 0) return <Screen title="Send money" back="/student"><Card tone="quiet"><p>You have $0.00, so there’s nothing to send yet.</p></Card></Screen>
  return (
    <Screen title="Send money" back="/student">
      <fieldset>
        <legend>To</legend>
        <div className="chips">
          {f.trusted.map(x => <button type="button" key={x.id} className="chip" aria-pressed={to === x.id} onClick={() => setTo(x.id)}>{x.name}</button>)}
          <button type="button" className="chip" aria-pressed={to === 'new'} onClick={() => setTo('new')}>Someone new</button>
        </div>
        {bad('to') && <p className="err" role="alert">{bad('to')}</p>}
      </fieldset>
      {to === 'new' && <>
        <Field label="Their name" value={v.name} maxLength={40} onChange={on('name')} error={bad('name')} autoComplete="off" />
        <Field label="Phone number or email" placeholder="+1" value={v.contact} onChange={on('contact')} error={bad('contact')} autoComplete="off" />
      </>}
      <Field label="Amount" prefix="$" inputMode="decimal" value={v.amount} onChange={e => set({ ...v, amount: e.target.value.replace(/[^\d.]/g, '') })} error={bad('amount')} hint={`Available: ${usd(f.balance, true)}`} />
      <Field label="What’s this for?" value={v.reason} maxLength={140} onChange={on('reason')} error={bad('reason')} hint={`${f.guardian} sees this if we need to ask.`} />
      <fieldset>
        <legend>Are you on a call right now? (optional)</legend>
        <div className="chips">{[['No', false], ['Yes', true]].map(([l, x]) => <button type="button" key={l} className="chip" aria-pressed={v.onCall === x} onClick={() => set({ ...v, onCall: v.onCall === x ? null : x })}>{l}</button>)}</div>
      </fieldset>
      {v.onCall && <Field label="About how many minutes?" inputMode="numeric" value={v.callMins} onChange={e => set({ ...v, callMins: e.target.value.replace(/\D/g, '').slice(0, 3) })} />}
      <div aria-live="polite">{will && <Card tone={will === 'trusted' ? 'arrived' : 'held'}><p>{WILL(f)[will]}</p></Card>}</div>
      <Button busy={t.busy} onClick={send}>{Number(v.amount) > 0 ? `Send ${usd(Math.round(Number(v.amount) * 100))}` : 'Send'}</Button>
      {checking && <p className="note" role="status">We’re checking whether this was sent. Don’t send it again yet.</p>}
      {!inline && <ErrorNote error={t.error} />}
      <LinkButton kind="secondary" to="/student">Cancel</LinkButton>
    </Screen>
  )
}

// Both answers must look identical on this phone, before and after.
export function Check() {
  const { data, refresh } = useApp(), f = data.family, t = useTask(), [done, setDone] = useState(false)
  const answer = type => t.run(async () => { await act(type); setDone(true); refresh() })
  if (done) return <Screen title="Answer sent"><p className="lead">{f.guardian} can see it.</p><LinkButton to="/student">Done</LinkButton></Screen>
  if (!f.check && !t.busy) return <Screen title="Nothing to answer right now" back="/student"><LinkButton to="/student">Back to home</LinkButton></Screen>
  return (
    <Screen title={`${f.guardian} is checking on you`}>
      <p className="lead">Use {FID} to show it’s you.</p>
      <PasskeyButton busy={t.busy} onClick={() => answer('check.answer')}>Answer</PasskeyButton>
      <Button kind="secondary" disabled={t.busy} onClick={() => answer('check.quiet')}>I can’t talk freely</Button>
      {t.error && <ErrorNote error={{ message: 'That didn’t go through. Try again.' }} />}
      <Link className="tlink" to="/student">Back to home</Link>
    </Screen>
  )
}

export function Sos() {
  const { data, refresh, now } = useApp(), f = data.family, t = useTask(), w = useTask(), started = useRef(false)
  const auto = useLocation().state?.go, raised = !!f.pause?.sos, [since, setSince] = useState(null)
  const raise = () => t.run(async () => { await act('sos'); setSince(now()); await refresh() })
  useEffect(() => { if (auto && !raised && !started.current) { started.current = true; raise() } }, [])
  const call = f.guardianPhone
    ? <LinkButton href={`tel:${f.guardianPhone}`} kind={raised ? 'secondary' : 'primary'}>Call {f.guardian}</LinkButton>
    : <p>Call {f.guardian} from your phone now.</p>
  if (!raised) {
    return (
      <Screen key="ask" title={t.busy ? `Telling ${f.guardian}…` : `${f.guardian} hasn’t been told yet`} back="/student">
        {t.error && t.error.code !== 'cancelled' && <ErrorNote error={{ message: `That didn’t go through. Call ${f.guardian} yourself now.` }} />}
        <PasskeyButton busy={t.busy} onClick={raise}>{t.error ? 'Try again' : `Tell ${f.guardian}`}</PasskeyButton>
        <p className="small">This pauses all payments and alerts {f.guardian}.</p>
        {t.error && call}
      </Screen>
    )
  }
  const told = f.pause.told, waiting = !told && since && now() - since < 10_000
  return (
    <Screen key={told ? 'told' : waiting ? 'wait' : 'no'} title={told ? `${f.guardian} has been told` : waiting ? `Telling ${f.guardian}…` : 'Payments are paused'}>
      {told ? <p className="lead">You can hang up now.</p>
        : !waiting && <p className="note" role="alert">Payments are paused, but we couldn’t reach {f.guardian}. Call now.</p>}
      <a className="btn primary" href={videoUrl(f.video)} target="_blank" rel="noreferrer">Video call {f.guardian}</a>
      {f.guardianPhone && call}
      <Card tone="quiet"><p>Real officers never ask for payment by phone or gift card.</p><p>Payments are paused until {f.guardian} lifts it.</p></Card>
      <fieldset>
        <legend>What are they asking for? (optional)</legend>
        <div className="chips">{['Gift cards', 'Bank transfer', 'Wire', 'Crypto', 'Other'].map(x => <button type="button" key={x} className="chip" aria-pressed={f.pause.want === x} disabled={w.busy} onClick={() => w.run(async () => { await api('/sos/want', { want: x }); await refresh() })}>{x}</button>)}</div>
      </fieldset>
      <ErrorNote error={w.error} />
      <LinkButton kind="secondary" to="/student">Done</LinkButton>
    </Screen>
  )
}
