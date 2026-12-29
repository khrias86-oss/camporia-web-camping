// Two browsers, one camper, and the real save server's code with an in-memory store.
//   VITE_CAMP_API=http://127.0.0.1:8787/api/camp npx vite --port 5199 --strictPort --host 127.0.0.1
//   node qa/two-devices.mjs
import http from 'node:http'
import { chromium } from 'playwright'
import { createCampServer } from '../server/lib/camp.js'

const SITE = 'http://127.0.0.1:5199'
const files = new Map()
let n = 0
const store = {
  read: async (p) => structuredClone(files.get(p) ?? null),
  create: async (p, data) => !files.has(p) && !!files.set(p, { data, etag: `${++n}` }),
  update: async (p, data, etag) => files.get(p)?.etag === etag && !!files.set(p, { data, etag: `${++n}` }),
  remove: async (p) => void files.delete(p),
}
const handle = createCampServer({ store, secret: 'test-only-'.repeat(4), origins: [SITE] })
const server = http
  .createServer(async (q, r) => {
    const parts = []
    for await (const c of q) parts.push(c)
    const res = await handle(new Request(`http://127.0.0.1:8787${q.url}`, { method: q.method, headers: q.headers, body: parts.length ? Buffer.concat(parts) : undefined }))
    r.writeHead(res.status, Object.fromEntries(res.headers))
    r.end(Buffer.from(await res.arrayBuffer()))
  })
  .listen(8787)

const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errs = []
const device = async () => {
  const p = await (await b.newContext({ viewport: { width: 400, height: 300 } })).newPage()
  p.on('pageerror', (e) => errs.push(e.message))
  // The scene itself is not under test, and drawing it twice in software is slow
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0 })
  await p.goto(SITE); await p.waitForTimeout(1500)
  await p.evaluate(async () => {
    window.G = (await import('/src/store/gameStore.ts')).useGameStore
    window.A = (await import('/src/cloud/account.ts')).useAccountStore
    window.P = (await import('/src/store/progressStore.ts')).useProgressStore
    window.write = (who, from, to) => { for (let k = from; k < to; k++) G.getState().addJournalEntry({ biomeId: 'mountain', biomeName: 'm', hour: 1, weather: 'clear', note: who + k }) }
  })
  return p
}
const state = (p) => p.evaluate(() => ({ gear: (G.getState().biomeGearMap.mountain ?? []).length, notes: G.getState().journal.map((j) => j.note), warmth: P.getState().warmth, error: A.getState().error }))
const [phone, pad] = [await device(), await device()]
await phone.evaluate(async () => {
  G.getState().setBiome('mountain')
  G.getState().replaceCurrentBiomeGear([{ instanceId: 'a', itemId: 'chair', x: 1, y: 0, z: 1, rotY: 0, placedAt: 1 }])
  write('phone', 0, 20)
  await A.getState().signUp('camper1', 'password1')
})
await pad.evaluate(() => A.getState().logIn('camper1', 'password1'))
const carried = await state(pad)
// Both change things before either hears from the other
await pad.evaluate(() => { G.getState().setBiome('mountain'); G.getState().replaceCurrentBiomeGear([]); G.getState().deleteJournalEntry(G.getState().journal[0].id); write('pad', 0, 10); P.getState().addWarmth(50) })
await phone.evaluate(async () => { write('phone', 20, 30); P.getState().addWarmth(80); await A.getState().syncNow() })
await pad.evaluate(() => A.getState().syncNow())
await phone.evaluate(() => A.getState().syncNow())
const [x, y] = [await state(phone), await state(pad)]
const checks = {
  'the camp arrives on the second device': carried.gear === 1 && carried.notes.length === 20 && !carried.error,
  'both devices end up the same': JSON.stringify(x) === JSON.stringify(y),
  'a packed-away camp stays packed away': x.gear === 0,
  'the newest 24 pages are kept': x.notes.length === 24 && ['phone29', 'pad9', 'phone18'].every((t) => x.notes.includes(t)),
  'a deleted page stays deleted': !x.notes.includes('phone19'),
  'nothing earned is lost': x.warmth === 80,
  'no errors': !errs.length && !x.error && !y.error,
}
for (const [id, ok] of Object.entries(checks)) console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}`)
if (Object.values(checks).includes(false)) console.log(JSON.stringify({ carried, x, y, errs }))
await b.close(); server.close()
process.exit(Object.values(checks).includes(false) ? 1 : 0)
