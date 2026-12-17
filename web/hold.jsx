import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { act, api, day, FID, time, usd, useApp, useLeft, useTask } from './lib.jsx'
import { Button, Card, Countdown, ErrorNote, FamilyLine, Icon, LinkButton, PasskeyButton, Screen, Seal, Sheet, Skeleton } from './ui.jsx'

export function Hold() {
  const { id } = useParams(), { data } = useApp(), [p, set] = useState(null), [error, setError] = useState(null)
  const live = data.activity.find(x => x.id === id)
  useEffect(() => { if (!live) api('/payment/' + encodeURIComponent(id)).then(set, setError) }, [id, !live])
  const pay = live || p, student = data.me.role === 'student', home = student ? '/student' : '/guardian'
  if (error && !pay) return <Screen title={error.code === 'not_yours' ? 'This link is for another family' : 'We can’t open this yet'} back={home}><Card tone="quiet"><p>{error.code === 'not_yours' ? 'There is nothing to show here.' : error.message}</p></Card></Screen>
  if (!pay) return <Screen title="Loading" hideTitle><Skeleton /></Screen>
  if (pay.status === 'held') return student ? <Wait p={pay} home={home} /> : <Decide p={pay} home={home} />
  return <Result key={pay.status} p={pay} student={student} home={home} />
}

const Person = ({ p }) => <><p className="amount">{usd(p.cents)}</p><p>to <b>{p.payee.name}</b></p><p className="small">{p.payee.masked}</p></>
const TimeUp = () => <p role="status">Time is up. Returning the money…</p>

function Decide({ p, home }) {
  const { data, refresh } = useApp(), a = data.family.student, t = useTask(), left = useLeft(p.deadline), [sure, setSure] = useState(false)
  const paused = !!data.family.pause, risky = !!p.explain || p.reports > 0
  const go = type => t.run(async () => { try { await act(type, { id: p.id }) } finally { setSure(false); await refresh() } })
  const why = p.holdReason === 'limit' ? `This is over the ${usd(data.family.rules.limit)} limit you set.`
    : p.holdReason === 'paused' ? 'Payments are paused.' : 'This is unusual because the person is new.'
  return (
    <Screen title={`${a} needs an answer`} tint back={home} right={<span className="pill held"><Icon name="clock" size={16} /> <Countdown deadline={p.deadline} /></span>}>
      <Card tone="held"><Person p={p} />{p.reason && <p>“{p.reason}”</p>}</Card>
      <Card>
        {p.explain ? <><h2>This looks like the {p.explain.label}</h2><p>{p.explain.advice}</p></> : <p>{why}</p>}
        {p.onCall && <p className="small">{a} is on a call{p.callMins ? `, for about ${p.callMins} minutes` : ''}.</p>}
      </Card>
      {p.reports > 0 && <Card tone="scam"><p><Icon name="warn" size={16} /> <b>Reported by {p.reports} {p.reports === 1 ? 'family' : 'families'}</b></p></Card>}
      <div className="decide">
        {left <= 0 ? <TimeUp /> : <>
          <PasskeyButton className="btn pass big" busy={t.busy} onClick={() => go('hold.stop')}>Stop it</PasskeyButton>
          {paused ? <p className="small center">Payments are paused, so you can’t allow this now.</p>
            : <Button kind="secondary" disabled={t.busy} onClick={() => risky ? setSure(true) : go('hold.allow')}>Allow · {FID}</Button>}
          <p className="small center">Not sure? Stop it. {a} gets the money back.</p>
        </>}
        <ErrorNote error={t.error} />
      </div>
      {sure && (
        <Sheet title={`Have you spoken to ${a} about this?`} onClose={() => setSure(false)}>
          <PasskeyButton busy={t.busy} onClick={() => go('hold.stop')}>Stop it</PasskeyButton>
          <Button kind="secondary" disabled={t.busy} onClick={() => go('hold.allow')}>Allow {usd(p.cents)}</Button>
        </Sheet>
      )}
    </Screen>
  )
}

// No release, cancel or remind button here. Anything the student can press,
// a scammer can make them press.
function Wait({ p, home }) {
  const { data } = useApp(), f = data.family, left = useLeft(p.deadline)
  const why = { new: 'You haven’t paid this person before.', limit: `This is over the limit ${f.guardian} set.`, reported: 'Another family has reported this person.', check: `${f.guardian} is waiting for you to answer a check.`, paused: 'Payments are paused.' }[p.holdReason]
  return (
    <Screen title="Held for safety" back={home}>
      <Card tone="held"><Person p={p} /><p><b>Your money is safe. It hasn’t reached them.</b></p></Card>
      <FamilyLine a={f.student} b={f.guardian} waiting>{left <= 0 ? <TimeUp /> : <Countdown deadline={p.deadline}>{t => `${f.guardian} has ${t} to answer`}</Countdown>}</FamilyLine>
      <p>{why}</p>
      {p.holdReason === 'check' && f.check && <LinkButton to="/student/check">Answer</LinkButton>}
      <p>If nobody answers, the money comes back to you.</p>
      <Card tone="quiet"><p>Real officers never ask for payment by phone or gift card.</p></Card>
      <LinkButton kind="secondary" to="/student/sos" state={{ go: true }}>Get help from family</LinkButton>
      <LinkButton kind="secondary" to={home}>Back to home</LinkButton>
    </Screen>
  )
}

function Result({ p, student, home }) {
  const { data, refresh } = useApp(), { guardian: k, student: a } = data.family, m = usd(p.cents), t = useTask()
  const title = {
    stopped: student ? `${k} stopped this. ${m} is back.` : `You stopped this. ${a} has the ${m} back.`,
    allowed: student ? `${k} allowed this. ${m} was sent.` : `You allowed this. ${m} was sent.`,
    expired: student ? `Nobody answered, so ${m} is back.` : `Time ran out, so ${a} has the ${m} back.`,
    paid: `${m} was sent to ${p.payee?.name}`, arrived: `${m} arrived`,
    sending: 'We’re checking whether this was sent', deciding: p.want === 'allow' ? 'Sending the money…' : 'Returning the money…', failed: 'That didn’t go through',
  }[p.status]
  const back = ['stopped', 'expired'].includes(p.status), open = ['sending', 'deciding'].includes(p.status)
  return (
    <Screen title={title} tint={!student} back={home}>
      <Card tone={open ? 'held' : p.status === 'failed' ? 'quiet' : 'arrived'}>
        {p.payee ? <Person p={p} /> : <><p className="amount">{m}</p><p>from <b>{k}</b></p></>}
        {p.reason && <p>“{p.reason}”</p>}
        <p className="small">{p.status === 'failed' ? 'No money moved.' : open ? 'This usually takes a few seconds. Don’t send it again yet.' : `${day(p.doneAt)} at ${time(p.doneAt)}`}</p>
      </Card>
      {p.signed && !open && <Seal>Signed by {p.signed.by} at {time(p.signed.at)}</Seal>}
      {!student && p.status === 'stopped' && (p.reportedByUs
        ? <p role="status">Thank you. Other families will be warned.</p>
        : <Card><h2>Warn other families</h2><p>Other families will see a warning about this person. It won’t block them.</p>
          <PasskeyButton busy={t.busy} onClick={() => t.run(async () => { await act('hold.report', { id: p.id }); await refresh() })}>Warn other families</PasskeyButton><ErrorNote error={t.error} /></Card>)}
      {back && student && <p>Real officers never ask for payment by phone or gift card.</p>}
      <LinkButton to={home}>Done</LinkButton>
      {!open && <p className="proof">Fiber payment {p.hash}</p>}
    </Screen>
  )
}
