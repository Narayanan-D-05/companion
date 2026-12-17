// Opens a Cloudflare quick tunnel, then starts Companion with the tunnel's
// address as its origin. Only the app is reachable, never the Fiber nodes.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PORT = process.env.PORT || '4870'
const bin = path.resolve('.fiber/cloudflared', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared')
const tunnel = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] })
let app, log = ''
const stop = code => { app?.kill(); tunnel.kill(); process.exit(code) }
tunnel.on('error', e => { console.error('cloudflared did not start:', e.message); stop(1) })
tunnel.on('exit', () => { console.log('The tunnel stopped. Run this again for a new address.'); stop(1) })
tunnel.stderr.on('data', d => {
  fs.appendFileSync('.fiber/cloudflared/tunnel.log', d)
  if (app) return
  log += d
  const url = log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0]
  if (!url) return
  // A new address means old passkeys stop working, so each address gets its own data.
  const data = `data/${new URL(url).hostname.split('.')[0]}.json`
  app = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit', env: { ...process.env, PORT, ORIGIN: url, TRUST_PROXY: '1', DATA_FILE: data } })
  app.on('exit', stop)
  fs.writeFileSync('.fiber/public-url.txt', url)
  console.log(`\nCompanion is online: ${url}\nKeep this window open. The address changes if it closes.\n`)
})
process.on('SIGINT', () => stop(0)); process.on('SIGTERM', () => stop(0))
