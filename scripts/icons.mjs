// Renders the app icons from icon.svg with the installed Chrome.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' })
for (const s of [192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } })
  await p.setContent(`<style>body{margin:0;background:#0B1A0F}svg{width:${s}px;height:${s}px;display:block}</style>${fs.readFileSync('public/icon.svg', 'utf8')}`)
  await p.screenshot({ path: `public/icon-${s}.png` })
}
await b.close()
