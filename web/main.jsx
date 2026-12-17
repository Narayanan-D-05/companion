import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/500.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/bricolage-grotesque/600.css'
import '@fontsource/bricolage-grotesque/700.css'
import '@fontsource/roboto-mono/400.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AppProvider, useApp } from './lib.jsx'
import { Button, Card, Screen, Skeleton } from './ui.jsx'
import { Accept, Invite, Rules, Welcome } from './setup.jsx'
import { Check, Home, Send, Sos } from './student.jsx'
import { CheckResult, Frozen, GuardianHome } from './guardian.jsx'
import { Hold } from './hold.jsx'
import { Details, Families } from './shared.jsx'
import { Landing } from './landing.jsx'

const home = d => !d.family ? '/onboard/invite' : d.me.role === 'student' ? '/student' : d.family.rules ? '/guardian' : '/onboard/envelope'

// Waits for the first answer from the server, then sends each person to their own screens.
function Gate({ role, inFamily = true, start }) {
  const { data, signedOut, offline, refresh } = useApp(), at = useLocation()
  if (signedOut) {
    // Only links that arrive in an alert are worth returning to after signing in.
    if (/^\/(hold|student\/check|guardian\/frozen)/.test(at.pathname)) { try { sessionStorage.next = at.pathname + at.search } catch { /* private mode */ } }
    return <Navigate to="/onboard" replace />
  }
  if (!data) {
    return (
      <Screen title={offline ? 'We can’t reach Companion' : 'Loading'} hideTitle={!offline}>
        {offline ? <Card><p>Check your connection and try again.</p><Button onClick={refresh}>Try again</Button></Card> : <Skeleton />}
      </Screen>
    )
  }
  if (start) return <Navigate to={home(data)} replace />
  if ((role && data.me.role !== role) || (inFamily && !data.family)) return <Navigate to={home(data)} replace />
  if (role === 'guardian' && !data.family.rules && at.pathname !== '/onboard/envelope') return <Navigate to="/onboard/envelope" replace />
  return <Outlet />
}
const Shell = () => <AppProvider><Outlet /></AppProvider>

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/network" element={<Families />} />
      <Route element={<Shell />}>
        <Route path="/app" element={<Gate start />} />
        <Route path="/onboard" element={<Welcome />} />
        <Route path="/onboard/accept" element={<Accept />} />
        <Route element={<Gate inFamily={false} role="student" />}><Route path="/onboard/invite" element={<Invite />} /></Route>
        <Route element={<Gate role="student" />}>
          <Route path="/student" element={<Home />} />
          <Route path="/student/send" element={<Send />} />
          <Route path="/student/check" element={<Check />} />
          <Route path="/student/sos" element={<Sos />} />
        </Route>
        <Route element={<Gate role="guardian" />}>
          <Route path="/onboard/envelope" element={<Rules first />} />
          <Route path="/guardian" element={<GuardianHome />} />
          <Route path="/guardian/rules" element={<Rules />} />
          <Route path="/guardian/check" element={<CheckResult />} />
          <Route path="/guardian/frozen" element={<Frozen />} />
        </Route>
        <Route element={<Gate />}>
          <Route path="/hold/:id" element={<Hold />} />
          <Route path="/details" element={<Details />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>,
)
