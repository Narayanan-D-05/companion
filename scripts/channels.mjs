// Shares faucet funds between the nodes, then opens family->student and family->payee.
import fs from 'node:fs'
import { ccc } from '@ckb-ccc/core'
import { FiberNodes, SHANNONS } from '../server/fiber.mjs'

const f = new FiberNodes()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const client = new ccc.ClientPublicTestnet()
const HOME = process.env.FIBER_HOME || '.fiber'
const addr = JSON.parse(fs.readFileSync(`${HOME}/addresses.json`, 'utf8'))
const lockOf = async a => (await ccc.Address.fromString(a, client)).script
const balance = async a => client.getBalanceSingle(await lockOf(a))
const ckb = n => Number(n / 1_000_000n) / 100

const signer = new ccc.SignerCkbPrivateKey(client, '0x' + fs.readFileSync(`${HOME}/family/testnet-key`, 'utf8').trim())
const have = {}
for (const n of Object.keys(addr)) have[n] = await balance(addr[n])
console.log('On-chain CKB:', Object.fromEntries(Object.entries(have).map(([k, v]) => [k, ckb(v)])))

const open = async (a, b) => {
  const pk = (await f.call(b, 'node_info')).pubkey
  return { pk, list: (await f.call(a, 'list_channels', { pubkey: pk })).channels }
}
const s0 = await open('family', 'student'), p0 = await open('family', 'payee')
if (!s0.list.length || !p0.list.length) {
  if (have.family < 2500n * SHANNONS && !s0.list.length) {
    console.log(`\nFund this testnet address at https://faucet.nervos.org first:\n${addr.family}`); process.exit(2)
  }
  const poor = ['student', 'payee'].filter(n => have[n] < 250n * SHANNONS && !(n === 'student' ? s0 : p0).list.length)
  if (poor.length) {
    const tx = ccc.Transaction.from({ outputs: await Promise.all(poor.map(async n => ({ lock: await lockOf(addr[n]), capacity: 400n * SHANNONS }))) })
    await tx.completeInputsByCapacity(signer)
    await tx.completeFeeBy(signer, 1500)
    const h = await signer.sendTransaction(tx)
    console.log('Sharing funds with', poor.join(' and '), h)
    await client.waitTransaction(h, 1, 180_000)
  }
}
const total = ckb(await balance(addr.family))
const size = Number(process.env.CHANNEL_CKB || Math.min(4000, Math.floor((total - 300) / 2)))
const ports = { student: 18438, payee: 18448 }
for (const peer of ['student', 'payee']) {
  let { pk, list } = await open('family', peer)
  const peerId = `/ip4/127.0.0.1/tcp/${ports[peer]}`
  try { await f.call('family', 'connect_peer', { pubkey: pk, address: peerId, save: true }) } catch (e) { console.log('connect:', e.message) }
  await sleep(2000)
  if (!list.length) {
    console.log(`Opening family -> ${peer} with ${size} CKB`)
    await f.call('family', 'open_channel', { pubkey: pk, funding_amount: '0x' + (BigInt(size) * SHANNONS).toString(16), public: true })
  }
  for (let i = 0; i < 120; i++) {
    ({ list } = await open('family', peer))
    const st = list[0]?.state?.state_name
    if (i % 4 === 0) console.log(` ${peer}: ${st ?? 'negotiating'}`)
    if (/ready/i.test(st ?? '') && !/awaiting/i.test(st)) break
    await sleep(5000)
  }
}
console.log(JSON.stringify(await f.info(), null, 1))
// The CKB client keeps a connection open, which would keep this process alive.
process.exit(0)
