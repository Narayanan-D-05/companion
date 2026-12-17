import { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { clock, Fid, useLeft } from './lib.jsx'

const P = {
  face: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 10v.5M15 10v.5M9 15c1.8 1.4 4.2 1.4 6 0',
  check: 'M5 12.5l4.5 4.5L19 7.5', clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18', back: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7', warn: 'M12 8v5M12 16.5v.1M12 3l9.5 17h-19z', down: 'M12 5v13M6 12.5l6 6 6-6', up: 'M12 19V6M6 11.5l6-6 6 6',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 21h4', return: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10', x: 'M6 6l12 12M18 6L6 18', video: 'M3 7h12v10H3zM15 11l6-3v8l-6-3',
}
export const Icon = ({ name, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>
)
export const Logo = () => (
  <span className="logo"><svg width="30" height="18" viewBox="0 0 30 18" aria-hidden="true"><path d="M8 9h14" stroke="#007A1E" strokeWidth="3" /><circle cx="7" cy="9" r="6" fill="#0B1A0F" /><circle cx="23" cy="9" r="6" fill="#00FF22" stroke="#0B1A0F" strokeWidth="1.5" /></svg>Companion</span>
)

// Focus moves to the title when a screen opens, so screen readers announce it.
export function Screen({ title, back, right, tint, children, hideTitle }) {
  const h = useRef(null)
  useEffect(() => { document.title = `${title} · Companion`; h.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [])
  return (
    <div className={`screen ${tint ? 'tint' : ''}`}>
      <div className="col">
        {(
          <header className="top">
            {back ? <Link className="tlink" to={back}><Icon name="back" /> Back</Link> : <Logo />}
            {right}
          </header>
        )}
        <main>
          <h1 ref={h} tabIndex={-1} className={hideTitle ? 'sr' : 'title'}>{title}</h1>
          {children}
        </main>
      </div>
    </div>
  )
}
export const Card = ({ tone = '', children, ...p }) => <section className={`card ${tone}`} {...p}>{children}</section>
export const PasskeyButton = ({ children, busy, ...p }) => (
  <button type="button" className="btn pass" disabled={busy} aria-busy={busy} {...p}>
    <span>{busy ? 'One moment…' : children}</span><small><Icon name="face" size={14} /> {Fid}</small>
  </button>
)
export const Button = ({ kind = 'primary', busy, children, ...p }) => <button type="button" className={`btn ${kind}`} disabled={busy} aria-busy={busy} {...p}>{busy ? 'One moment…' : children}</button>
export const LinkButton = ({ kind = 'primary', children, href, to, ...p }) =>
  to ? <Link className={`btn ${kind}`} to={to} {...p}>{children}</Link> : <a className={`btn ${kind}`} href={href} {...p}>{children}</a>

export function Field({ label, hint, error, prefix, inputRef, ...p }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`input ${error ? 'bad' : ''}`}>
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input id={id} ref={inputRef} aria-invalid={!!error} aria-describedby={error || hint ? id + 'h' : undefined} {...p} />
      </div>
      {(error || hint) && <p id={id + 'h'} className={error ? 'err' : 'hint'} role={error ? 'alert' : undefined}>{error || hint}</p>}
    </div>
  )
}
export const ErrorNote = ({ error }) => error ? <p className="note" role="alert"><Icon name="warn" size={18} /> <span>{error.message}</span></p> : null
export const Banner = ({ to, children, action, good }) => {
  const inner = <><span>{children}</span>{action && <b>{action}</b>}</>
  return to ? <Link className="banner" to={to}>{inner}</Link> : <div className={`banner ${good ? 'good' : ''}`} role="status">{inner}</div>
}
export const FamilyLine = ({ a, b, waiting, children }) => (
  <div className="fam">
    <div className={`line ${waiting ? 'pulse' : ''}`} aria-hidden="true"><i>{a?.[0]?.toUpperCase() ?? '?'}</i><hr /><i>{b?.[0]?.toUpperCase() ?? '?'}</i></div>
    <p>{children}</p>
  </div>
)
export const Seal = ({ children }) => <p className="seal"><Icon name="check" size={16} /> {children}</p>

// Announced only at 10, 5 and 1 minute, never every second.
export function Countdown({ deadline, children }) {
  const left = useLeft(deadline), m = Math.ceil(left / 60_000)
  const say = [10, 5, 1].includes(m) ? `${m} ${m === 1 ? 'minute' : 'minutes'} left` : ''
  return <><span className="tnum" aria-hidden="true">{children ? children(clock(left)) : clock(left)}</span><span className="sr">{children ? children(`about ${m} min`) : `About ${m} minutes left`}</span><span className="sr" role="status">{say}</span></>
}

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null), id = useId()
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }}>
      <div className="stack"><h2 id={id}>{title}</h2>{children}</div>
    </dialog>
  )
}
export const Skeleton = () => <div className="stack skel" aria-label="Loading" role="status"><div style={{ height: 130 }} /><div style={{ height: 56 }} /><div style={{ height: 90 }} /></div>
