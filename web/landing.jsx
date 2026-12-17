import { Link } from 'react-router-dom'
import { FamilyLine, Logo } from './ui.jsx'

const STEPS = [
  ['Set up together', 'The student creates an account with a passkey and sends a link. The parent accepts and sets the rules once.'],
  ['The allowance arrives', 'It comes every week by itself. Nobody has to open the app.'],
  ['A new person is held', 'Rent to a trusted person goes straight through. A payment to anyone new waits, and the person gets nothing yet.'],
  ['Family decides', 'The parent sees who, how much and why, then stops it or allows it. With no answer, the money goes back to the student.'],
  ['Check on each other', 'Got a frightening call about your child? One tap asks their own phone to answer.'],
]
const SAFE = [
  ['Silence is safe', 'If nobody answers in time, the money returns to the student.'],
  ['A fresh passkey for every decision', 'Stopping, allowing, changing rules and lifting a pause each need the parent’s own phone.'],
  ['No release button for the student', 'A scammer on the phone can’t talk them into pressing something that isn’t there.'],
  ['Help without explaining', 'The student can pause all payments and alert family from home.'],
  ['A quiet way to answer', 'When they can’t talk freely, the student can say so without it showing on their screen.'],
  ['Families warn each other', 'After stopping a payment, a parent can warn others. Warnings never block anyone by themselves.'],
]
const FAQ = [
  ['What can’t Companion protect?', 'It doesn’t protect bank accounts or cards, and it can’t stop gift cards or wires bought elsewhere. It only controls money held in the app.'],
  ['Does a check prove my child is safe?', 'No. It proves that their phone answered with their passkey. Call them on video too.'],
  ['Who holds the money?', 'In this test version, Companion runs the payment nodes and keeps each family’s balance. Before real money is used, that needs a licensed partner and a security audit.'],
  ['What is it built on?', 'Fiber Network, a fast payment network on Nervos CKB. A held payment is locked on the way, so the person can’t claim it until the parent allows it.'],
  ['Is this real money?', 'No. This is a test version that uses test money with no value.'],
]

export function Landing() {
  return (
    <div className="land">
      <header className="wrap nav">
        <Logo />
        <nav aria-label="Main"><a href="#how">How it works</a><a href="#safe">Safeguards</a><a href="#faq">Questions</a><Link className="btn primary" to="/app">Open the app</Link></nav>
      </header>
      <main style={{ display: 'block' }}>
        <div className="wrap hero">
          <div className="stack" style={{ gap: 24 }}>
            <h1>Money from home, with family watching.</h1>
            <p className="lead">Scammers win by cutting students off from family. Companion asks a parent before money goes to anyone new.</p>
            <div className="cta"><Link className="btn primary" to="/app">Open the app</Link><a className="btn secondary" href="#how">See how it works</a></div>
            <p><span className="pill held">Test version. No real money.</span></p>
          </div>
          <div className="phones" role="img" aria-label="Two phones. The student sees a payment held for safety. The parent sees buttons to stop or allow it.">
            <div className="phone" aria-hidden="true">
              <b className="h">Held for safety</b>
              <div className="card held"><p className="amount">$200</p><p>to <b>Officer Mark</b></p><p><b>Your money is safe.</b></p></div>
              <FamilyLine a="A" b="K">Kavya has 29:41 to answer</FamilyLine>
              <p>If nobody answers, the money comes back to you.</p>
              <span className="btn secondary">Get help from family</span>
            </div>
            <div className="phone" aria-hidden="true">
              <b className="h">Arjun needs an answer</b>
              <div className="card held"><p className="amount">$200</p><p>to <b>Officer Mark</b></p><p>“immigration bond”</p></div>
              <div className="card"><b>This looks like the fake officer scam</b><p>Real officers never ask for payment by phone.</p></div>
              <span className="btn pass">Stop it</span><span className="btn secondary">Allow</span>
            </div>
          </div>
        </div>
        <section className="band" id="how"><div className="wrap">
          <h2>One setup, then only when it matters</h2>
          <ol className="steps">{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
        </div></section>
        <section className="sec wrap" id="safe"><h2>Built for the worst phone call</h2><div className="safe">{SAFE.map(([t, d]) => <div key={t}><h3>{t}</h3><p className="lead">{d}</p></div>)}</div></section>
        <section className="sec wrap" id="faq" style={{ paddingTop: 0 }}><h2>Questions</h2><div className="faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><div><p>{a}</p></div></details>)}</div></section>
      </main>
      <footer><div className="wrap"><Logo /><Link className="tlink" to="/network">Families protected</Link><p className="small">Test version. No real money.</p></div></footer>
    </div>
  )
}
