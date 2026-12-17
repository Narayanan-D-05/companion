// The only file that talks to Fiber nodes.
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'

export const SHANNONS = 100_000_000n
// Test rate: dollars on screen are CKB in the channels.
export const CKB_PER_USD = Number(process.env.CKB_PER_USD || 1)
export const centsToShannons = c => (BigInt(c) * SHANNONS * BigInt(Math.round(CKB_PER_USD * 1000))) / 100_000n
const hex = n => '0x' + BigInt(n).toString(16)
const sleep = ms => new Promise(r => setTimeout(r, ms))

export async function rpc(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params: params === undefined ? [] : [params] }),
    signal: AbortSignal.timeout(15_000),
  })
  const body = await res.json()
  if (body.error) throw new Error(`${method}: ${body.error.message}${body.error.data ? ' ' + JSON.stringify(body.error.data) : ''}`)
  return body.result
}

export function newSecret() {
  const preimage = randomBytes(32)
  return {
    preimage: '0x' + preimage.toString('hex'),
    hash: '0x' + createHash('sha256').update(preimage).digest('hex'),
  }
}

const URLS = {
  family: process.env.FIBER_FAMILY_RPC || 'http://127.0.0.1:18427',
  student: process.env.FIBER_STUDENT_RPC || 'http://127.0.0.1:18437',
  payee: process.env.FIBER_PAYEE_RPC || 'http://127.0.0.1:18447',
}

export class FiberNodes {
  trusted = new Map()
  // Another program may be using a port we expect. Refuse any node that does not
  // hold this project's key, so we never move someone else's channel funds.
  verify(node) {
    if (!this.trusted.has(node)) {
      const check = (async () => {
        const locks = JSON.parse(process.env.FIBER_LOCK_ARGS || fs.readFileSync(`${process.env.FIBER_HOME || '.fiber'}/lock-args.json`, 'utf8'))
        const info = await rpc(URLS[node], 'node_info')
        if (info.default_funding_lock_script.args !== locks[node]) throw new Error(`The node at ${URLS[node]} is not this project's ${node} node`)
      })()
      this.trusted.set(node, check)
      check.catch(() => this.trusted.delete(node))
    }
    return this.trusted.get(node)
  }
  async call(node, method, params) { await this.verify(node); return rpc(URLS[node], method, params) }

  async invoice(node, { cents, hash, preimage, description, feeRoom }) {
    const r = await this.call(node, 'new_invoice', {
      // Allowances carry 0.5% extra, so the student can always send their whole
      // balance. 0.5% is the most a payment may spend on routing fees by default.
      amount: hex(feeRoom ? centsToShannons(cents) * 1005n / 1000n + 1n : centsToShannons(cents)),
      currency: 'Fibt',
      description,
      expiry: hex(86_400),
      // 16 h is the Fiber minimum. If our server dies, an unanswered hold still
      // falls back to the student when this lock runs out.
      final_expiry_delta: hex(16 * 3600 * 1000),
      hash_algorithm: 'sha256',
      ...(preimage ? { payment_preimage: preimage } : { payment_hash: hash }),
    })
    return r.invoice_address
  }
  async pay(node, invoice) {
    const r = await this.call(node, 'send_payment', { invoice })
    return r.payment_hash
  }
  // Created | Inflight | Success | Failed, or null when the node never saw it
  async paymentStatus(node, hash) {
    try { return (await this.call(node, 'get_payment', { payment_hash: hash })).status }
    catch (e) { if (/not found/i.test(e.message)) return null; throw e }
  }
  async invoiceStatus(node, hash) {
    try { return (await this.call(node, 'get_invoice', { payment_hash: hash })).status }
    catch (e) { if (/not found/i.test(e.message)) return null; throw e }
  }
  async settle(node, hash, preimage) {
    await this.call(node, 'settle_invoice', { payment_hash: hash, payment_preimage: preimage })
  }
  async cancel(node, hash) { await this.call(node, 'cancel_invoice', { payment_hash: hash }) }

  async waitPayment(node, hash, want, ms = 30_000) {
    const end = Date.now() + ms
    for (;;) {
      const s = await this.paymentStatus(node, hash)
      if (s === want) return true
      if (s === 'Success' || s === 'Failed') return false
      if (Date.now() > end) throw new Error('timeout')
      await sleep(150)
    }
  }
  async waitInvoice(node, hash, want, ms = 30_000) {
    const end = Date.now() + ms
    for (;;) {
      const s = await this.invoiceStatus(node, hash)
      if (s === want) return true
      if (Date.now() > end) return false
      await sleep(150)
    }
  }
  async info() {
    const out = {}
    for (const n of Object.keys(URLS)) {
      try {
        const i = await this.call(n, 'node_info')
        const { channels } = await this.call(n, 'list_channels', {})
        out[n] = {
          online: true, pubkey: i.pubkey, version: i.version,
          channels: channels.map(c => ({
            id: c.channel_id, state: c.state?.state_name, outpoint: c.channel_outpoint,
            local: Number(BigInt(c.local_balance) / 1_000_000n) / 100,
            remote: Number(BigInt(c.remote_balance) / 1_000_000n) / 100,
            // Money locked in payments that are still held.
            locked: Number(BigInt(c.offered_tlc_balance) / 1_000_000n) / 100,
          })),
        }
      } catch { out[n] = { online: false, channels: [] } }
    }
    return out
  }
}
