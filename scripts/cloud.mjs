// Runs the Fiber nodes and the app together on one server.
// If either stops, everything stops, so the host can restart it cleanly.
import { spawn, spawnSync } from 'node:child_process'

const run = (file, env = {}) => spawn(process.execPath, [file], { stdio: 'inherit', env: { ...process.env, ...env } })
if (!process.env.ORIGIN?.startsWith('https://')) {
  console.error('Set ORIGIN to the public HTTPS address. Passkeys are tied to it.')
  process.exit(1)
}
// Wallets are created in a separate short process, so its memory is freed.
const init = spawnSync(process.execPath, ['scripts/nodes.mjs', '--init'], { stdio: 'inherit' })
if (init.status) process.exit(init.status)
const kids = [run('scripts/nodes.mjs'), run('server/index.mjs', { HOST: '0.0.0.0', TRUST_PROXY: process.env.TRUST_PROXY || '1' })]
// Opens the channels on the first start and reconnects them after a restart.
// Until the family address is funded, this prints the address and tries again.
const channels = () => {
  if (!stopping) run('scripts/channels.mjs').on('exit', code => { if (code) setTimeout(channels, 60_000) })
}
setTimeout(channels, 20_000)
let stopping = false
const stop = code => {
  if (stopping) return
  stopping = true
  kids.forEach(k => k.kill('SIGTERM'))
  setTimeout(() => process.exit(code), 5000)
}
kids.forEach(k => k.on('exit', () => stop(1)))
process.on('SIGTERM', () => stop(0))
process.on('SIGINT', () => stop(0))
