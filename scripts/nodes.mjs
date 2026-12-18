// Creates (once) and runs the three local Fiber testnet nodes.
// Keys live in .fiber/ which is git-ignored. Testnet only.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(process.env.FIBER_HOME || '.fiber')
const BIN_DIR = path.resolve(process.env.FIBER_BIN || path.join(ROOT, 'bin'))
const BIN = path.join(BIN_DIR, process.platform === 'win32' ? 'fnn.exe' : 'fnn')
const NODES = [
  { name: 'family', p2p: 18428, rpc: 18427 },
  { name: 'student', p2p: 18438, rpc: 18437 },
  { name: 'payee', p2p: 18448, rpc: 18447 },
]
const base = fs.readFileSync(path.join(BIN_DIR, 'config/testnet/config.yml'), 'utf8')
// The CKB library is large, so it is loaded only when a wallet has to be created.
// That keeps this long-running process small enough for a 512 MB server.
let lib
const ckbLib = async () => {
  if (!lib) {
    const { ccc } = await import('@ckb-ccc/core')
    lib = { ccc, client: new ccc.ClientPublicTestnet() }
  }
  return lib
}
// With WALLET_SEED set, a server that lost its disk gets the same wallets again.
const seed = process.env.WALLET_SEED
if (seed && seed.length < 24) throw new Error('WALLET_SEED must be at least 24 characters')
const newKey = name => seed ? createHash('sha256').update(`${seed}:${name}`).digest('hex') : randomBytes(32).toString('hex')
fs.mkdirSync(ROOT, { recursive: true })
const pwFile = path.join(ROOT, 'password')
if (!fs.existsSync(pwFile)) fs.writeFileSync(pwFile, randomBytes(24).toString('hex'))
const password = fs.readFileSync(pwFile, 'utf8')
const addrFile = path.join(ROOT, 'addresses.json')
const addresses = fs.existsSync(addrFile) ? JSON.parse(fs.readFileSync(addrFile, 'utf8')) : {}

for (const n of NODES) {
  const dir = path.join(ROOT, n.name)
  fs.mkdirSync(path.join(dir, 'ckb'), { recursive: true })
  if (!addresses[n.name]) {
    const key = newKey(n.name)
    const { ccc, client } = await ckbLib()
    fs.writeFileSync(path.join(dir, 'ckb/key'), key)
    // Kept so channels.mjs can share faucet funds between the nodes.
    fs.writeFileSync(path.join(dir, 'testnet-key'), key)
    const signer = new ccc.SignerCkbPrivateKey(client, '0x' + key)
    addresses[n.name] = await signer.getRecommendedAddress()
  }
  fs.writeFileSync(path.join(dir, 'config.yml'), base
    .replace('/ip4/0.0.0.0/tcp/8228', `/ip4/127.0.0.1/tcp/${n.p2p}`)
    .replace('127.0.0.1:8227', `127.0.0.1:${n.rpc}`)
    .replace('announce_listening_addr: true', 'announce_listening_addr: false'))
}
fs.writeFileSync(addrFile, JSON.stringify(addresses, null, 2))
const lockFile = path.join(ROOT, 'lock-args.json')
if (!fs.existsSync(lockFile)) {
  const { ccc, client } = await ckbLib()
  const lockArgs = {}
  for (const [k, a] of Object.entries(addresses)) lockArgs[k] = (await ccc.Address.fromString(a, client)).script.args
  fs.writeFileSync(lockFile, JSON.stringify(lockArgs, null, 2))
}
console.log('Testnet addresses:\n', addresses)
if (process.argv.includes('--init')) process.exit(0)

let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  kids.forEach(k => k.kill())
  setTimeout(() => process.exit(code), 3000)
}
const kids = NODES.map(n => {
  const dir = path.join(ROOT, n.name)
  const log = fs.openSync(path.join(dir, 'node.log'), 'a')
  const kid = spawn(BIN, ['-c', path.join(dir, 'config.yml'), '-d', dir], {
    env: { ...process.env, FIBER_SECRET_KEY_PASSWORD: password, RUST_LOG: 'info' },
    stdio: ['ignore', log, log],
  })
  kid.on('exit', code => { console.log(`${n.name} node stopped (code ${code}). See ${n.name}/node.log`); stop(1) })
  console.log(`${n.name} node running, RPC 127.0.0.1:${n.rpc}`)
  return kid
})
process.on('SIGINT', () => stop(0)); process.on('SIGTERM', () => stop(0))
