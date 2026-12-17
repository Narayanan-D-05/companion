// Stands in for the nodes in the money-rule tests only. The app never uses it.
import { createHash } from 'node:crypto'

export class FakeFiber {
  inv = new Map()
  async invoice(node, { hash, preimage }) {
    const h = preimage ? '0x' + createHash('sha256').update(Buffer.from(preimage.slice(2), 'hex')).digest('hex') : hash
    this.inv.set(h, { status: 'Open', auto: !!preimage })
    return 'fake' + h
  }
  async pay(_, invoice) {
    const h = invoice.slice(4), i = this.inv.get(h)
    if (!i || i.status !== 'Open') throw new Error('invoice is not open')
    i.status = i.auto ? 'Paid' : 'Received'
    return h
  }
  async paymentStatus(_, h) {
    const s = this.inv.get(h)?.status
    return s ? { Open: null, Received: 'Inflight', Paid: 'Success', Cancelled: 'Failed' }[s] : null
  }
  async invoiceStatus(_, h) { return this.inv.get(h)?.status ?? null }
  async settle(_, h, preimage) {
    const ok = '0x' + createHash('sha256').update(Buffer.from(preimage.slice(2), 'hex')).digest('hex') === h
    const i = this.inv.get(h)
    if (!ok || i?.status !== 'Received') throw new Error('cannot settle')
    i.status = 'Paid'
  }
  async cancel(_, h) {
    const i = this.inv.get(h)
    if (!i || i.status === 'Paid' || i.status === 'Cancelled') throw new Error('cannot cancel')
    i.status = 'Cancelled'
  }
  async waitPayment(n, h, want) { return (await this.paymentStatus(n, h)) === want }
  async waitInvoice(n, h, want) { return (await this.invoiceStatus(n, h)) === want }
  async info() { return {} }
}
