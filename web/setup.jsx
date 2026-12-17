import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { act, api, date, login, register, supported, usd, useApp, useTask } from './lib.jsx'
import { Banner, Button, Card, ErrorNote, FamilyLine, Field, Icon, PasskeyButton, Screen, Skeleton } from './ui.jsx'

const afterLogin = () => {
  let next
  try { next = sessionStorage.next; delete sessionStorage.next } catch { /* private mode */ }
  return next || '/app'
}
const Unsupported = () => (
  <Card tone="held">
    <h2>This browser can’t use passkeys</h2>
    <p>Open this page in Chrome or Safari to continue.</p>
    <CopyLink link={location.href} kind="secondary" />
  </Card>
)
function CopyLink({ link, kind }) {
  const [state, set] = useState('')
  useEffect(() => { if (state === 'done') { const t = setTimeout(() => set(''), 2000); return () => clearTimeout(t) } }, [state])
  const copy = () => navigator.clipboard.writeText(link).then(() => set('done'), () => set('fail'))
  return <>
    <Button kind={kind} onClick={copy}><span aria-live="polite">{state === 'done' ? 'Copied' : 'Copy link'}</span></Button>
    {state === 'fail' && <p className="proof" style={{ userSelect: 'all' }}>{link}</p>}
  </>
}

export function Welcome() {
  const { refresh } = useApp(), nav = useNavigate(), t = useTask(), input = useRef(null)
  const [name, setName] = useState('')
  const create = () => {
    if (!name.trim()) { t.setError({ code: 'name', message: 'Enter your name.' }); return input.current.focus() }
    t.run(async () => { await register({ name }); await refresh(); nav('/onboard/invite') })
  }
  const signIn = () => t.run(async () => { await login(); await refresh(); nav(afterLogin(), { replace: true }) })
  const ok = supported()
  return (
    <Screen title="Money from home, with family watching" right={<span className="pill">Test version</span>} back={null}>
      {!ok && <Unsupported />}
      <form className="stack" onSubmit={e => { e.preventDefault(); create() }}>
        <Field label="Your name" inputRef={input} value={name} autoComplete="given-name" maxLength={40} onChange={e => setName(e.target.value)} error={t.error?.code === 'name' && t.error.message} />
        <PasskeyButton busy={t.busy} disabled={t.busy || !ok} onClick={create}>Create account</PasskeyButton>
      </form>
      <div className="sep">or</div>
      <Button kind="secondary" busy={t.busy} disabled={t.busy || !ok} onClick={signIn}>I already use Companion</Button>
      {t.error?.code !== 'name' && <ErrorNote error={t.error} />}
      <p className="small center">No password. No recovery phrase.</p>
      <Card tone="quiet"><p>Family sent you a link?</p><Link className="tlink" to="/onboard/accept">Join as a parent</Link></Card>
    </Screen>
  )
}

export function Invite() {
  const { data, offline } = useApp()
  if (data.family) return <Navigate to="/student" replace state={{ joined: true }} />
  const link = `${location.origin}/onboard/accept?code=${data.invite}`
  const msg = `${data.me.name} wants you as their Companion. You’ll be asked before any unusual payment leaves their account. Open this and use Face ID or your fingerprint: ${link}`
  return (
    <Screen title="Invite your parent">
      {offline && <Banner>You’re offline. We’ll keep waiting.</Banner>}
      <p className="lead">They’ll be asked before any unusual payment leaves. It takes them about a minute.</p>
      <FamilyLine a={data.me.name} waiting>Waiting for your parent to accept</FamilyLine>
      <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      <CopyLink link={link} kind="secondary" />
      <p className="small">Nothing is set up until they accept. You can close this page and come back.</p>
    </Screen>
  )
}

export function Accept() {
  const [q, setQ] = useSearchParams(), code = q.get('code')
  const { refresh } = useApp(), nav = useNavigate(), t = useTask()
  const [inv, setInv] = useState(null), [typed, setTyped] = useState('')
  const [name, setName] = useState(''), [phone, setPhone] = useState('')
  useEffect(() => { if (code) api('/invite/' + encodeURIComponent(code)).then(setInv, e => setInv({ error: e })) }, [code])
  const signIn = () => t.run(async () => { await login(); await refresh(); nav('/app', { replace: true }) })
  const accept = () => t.run(async () => {
    await register({ code, name, phone: phone.trim() || undefined })
    await refresh()
    nav('/onboard/envelope', { replace: true })
  })

  if (!code) {
    const go = () => { const c = typed.trim(); setQ({ code: c.includes('code=') ? c.split('code=')[1].split('&')[0] : c }) }
    return (
      <Screen title="Join as a parent" back="/onboard">
        <p className="lead">Open the link your child sent you, or paste it here.</p>
        <Field label="Link or code" value={typed} onChange={e => setTyped(e.target.value)} />
        <Button disabled={!typed.trim()} onClick={go}>Continue</Button>
      </Screen>
    )
  }
  if (!inv) return <Screen title="Loading" hideTitle><Skeleton /></Screen>
  if (inv.error) {
    return (
      <Screen title={inv.error.code === 'bad_invite' ? 'This link isn’t valid' : 'We can’t open this link yet'} back="/onboard">
        <Card tone="held"><p>{inv.error.message}</p></Card>
        {inv.error.code !== 'bad_invite' && <Button onClick={() => location.reload()}>Try again</Button>}
      </Screen>
    )
  }
  if (inv.used) {
    return (
      <Screen title="This family is already set up">
        <p className="lead">If it’s yours, sign in to continue.</p>
        <PasskeyButton busy={t.busy} onClick={signIn}>Sign in</PasskeyButton>
        <ErrorNote error={t.error} />
      </Screen>
    )
  }
  const bad = k => t.error?.code === k && t.error.message
  return (
    <Screen title={`${inv.student} wants you as their Companion`} tint>
      <ul className="points">
        <li><Icon name="down" /> Their allowance arrives by itself.</li>
        <li><Icon name="bell" /> You’re asked before any unusual payment.</li>
        <li><Icon name="return" /> <span>If you don’t answer, the money goes back to {inv.student}.</span></li>
      </ul>
      {!supported() && <Unsupported />}
      <Field label="Your name" value={name} autoComplete="given-name" maxLength={40} onChange={e => setName(e.target.value)} error={bad('name')} />
      <Field label="Your phone number (optional)" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" value={phone} onChange={e => setPhone(e.target.value)} error={bad('contact')} hint={`So ${inv.student} can call you in an emergency.`} />
      <PasskeyButton busy={t.busy} disabled={t.busy || !supported()} onClick={accept}>Accept</PasskeyButton>
      {!bad('name') && !bad('contact') && <ErrorNote error={t.error} />}
    </Screen>
  )
}

const mask = c => c.includes('@') ? `${c[0]}•••@${c.split('@')[1]}` : `${c.startsWith('+1') ? '+1' : c.slice(0, 3)} ••• ${c.slice(-4)}`
export function Rules({ first }) {
  const { data, refresh } = useApp(), nav = useNavigate(), t = useTask()
  const f = data.family, was = f.rules
  const [weekly, setWeekly] = useState(String(was ? was.weekly / 100 : 150))
  const [limit, setLimit] = useState(String(was ? was.limit / 100 : 1000))
  const [trusted, setTrusted] = useState(f.trusted)
  const saved = useRef(false)
  const [adding, setAdding] = useState(null), [addError, setAddError] = useState(null)
  if (first && was && !t.busy && !saved.current) return <Navigate to="/guardian" replace />

  const w = Math.round(Number(weekly) * 100), l = Math.round(Number(limit) * 100)
  const changes = was ? [
    w !== was.weekly && `Weekly: ${usd(was.weekly)} → ${usd(w || 0)}`,
    l !== was.limit && `Ask me above: ${usd(was.limit)} → ${usd(l || 0)}`,
    ...trusted.filter(x => !x.id).map(x => `Add ${x.name}`),
    ...f.trusted.filter(x => !trusted.some(y => y.id === x.id)).map(x => `Remove ${x.name}`),
  ].filter(Boolean) : []
  const add = () => {
    const name = adding.name.trim(), contact = adding.contact.trim()
    if (!name) return setAddError({ name: 'Enter their name.' })
    if (!contact.includes('@') && !contact.startsWith('+')) return setAddError({ contact: contact ? 'Add the country code, like +91.' : 'Enter a phone number or email.' })
    if (contact.includes('@') ? !/^\S+@\S+\.\S+$/.test(contact) : !/^\+[\d\s().-]{7,22}$/.test(contact)) return setAddError({ contact: 'Check this phone number or email.' })
    setTrusted([...trusted, { name, contact, masked: mask(contact) }]); setAdding(null); setAddError(null)
  }
  const save = () => t.run(async () => {
    if (!(w > 0)) throw { code: 'weekly', message: 'Enter an amount.' }
    if (!(l > 0)) throw { code: 'limit', message: 'Enter an amount.' }
    await act('rules.set', { weekly, limit, trusted: trusted.map(({ id, name, contact }) => id ? { id } : { name, contact }) })
    saved.current = true
    await refresh()
    nav('/guardian', { replace: true, state: { saved: first ? 'Your rules are set.' : 'Your changes are saved.' } })
  })
  const bad = k => t.error?.code === k && t.error.message
  return (
    <Screen title={first ? 'Set the family rules' : 'Family rules'} tint back={first ? null : '/guardian'}>
      {was && <p className="small">Approved on {date(was.at)}. They end on {date(was.until)} next year.</p>}
      <Field label="Every week" prefix="$" inputMode="decimal" value={weekly} onChange={e => setWeekly(e.target.value.replace(/[^\d.]/g, ''))} error={bad('weekly')} />
      <Field label="Ask me above" prefix="$" inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value.replace(/[^\d.]/g, ''))} error={bad('limit')} hint="Larger payments wait for you." />
      <section>
        <p className="label">People you trust</p>
        <p className="small">Paid without asking, up to your limit.</p>
        <ul className="rows">
          {trusted.map(x => (
            <li key={x.id || x.contact} className="row">
              <span><b>{x.name}</b><span className="small">{x.masked}</span></span>
              <button type="button" className="tlink" aria-label={`Remove ${x.name}`} onClick={() => setTrusted(trusted.filter(y => y !== x))}><Icon name="x" /></button>
            </li>
          ))}
        </ul>
        {!trusted.length && !adding && <p className="small">Add rent or the university now, or do it later.</p>}
        {adding ? (
          <Card>
            <Field label="Their name" value={adding.name} maxLength={40} onChange={e => setAdding({ ...adding, name: e.target.value })} error={addError?.name} />
            <Field label="Phone number or email" placeholder="+1" value={adding.contact} onChange={e => setAdding({ ...adding, contact: e.target.value })} error={addError?.contact} />
            <Button onClick={add}>Add this person</Button>
            <button type="button" className="tlink" onClick={() => { setAdding(null); setAddError(null) }}>Cancel</button>
          </Card>
        ) : <button type="button" className="tlink" onClick={() => setAdding({ name: '', contact: '' })}>Add a person</button>}
      </section>
      {first
        ? <Card tone="quiet"><p aria-live="polite">{usd(w || 0)} every week, starting today. Anyone new, or more than {usd(l || 0)}, waits for you.</p></Card>
        : !!changes.length && <Card tone="quiet"><p className="label">What’s changing</p>{changes.map(c => <p key={c}>{c}</p>)}</Card>}
      <PasskeyButton busy={t.busy} disabled={t.busy || !!adding || (!first && !changes.length)} onClick={save}>{first ? 'Approve' : 'Save changes'}</PasskeyButton>
      {!bad('weekly') && !bad('limit') && <ErrorNote error={t.error && { message: t.error.code === 'cancelled' ? 'That was cancelled. Nothing has changed.' : t.error.message }} />}
      <p className="small">{f.student} can read these rules but can’t change them.</p>
    </Screen>
  )
}
