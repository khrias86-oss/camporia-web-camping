// A first visit on six screens: is what we ask for in reach, does anything cover anything, and do four taps make a first camp?
//   node qa/first-visit.mjs http://127.0.0.1:5174/ [outDir]
import { chromium } from 'playwright'
import { inspect } from './inspect.mjs'
const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const out = process.argv[3]
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let bad = 0
const report = (id, problems) => { if (problems.length) bad++; console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${id}  ${problems.join(' | ')}`) }

for (const [id, w, h, touch] of [['phone-360', 360, 740, true], ['phone-390', 390, 844, true], ['phone-430', 430, 932, true], ['phone-sideways', 844, 390, true], ['tablet', 820, 1180, true], ['pc', 1280, 800, false]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })
  const p = await c.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.addInitScript(() => {
    const q = new Map(); let n = 1, now = 1000
    window.requestAnimationFrame = (f) => (q.set(n, f), n++); window.cancelAnimationFrame = (i) => q.delete(i); performance.now = () => now
    window.__step = (k = 1, dt = 33) => { for (let i = 0; i < k; i++) { now += dt; const l = [...q.values()]; q.clear(); l.forEach((f) => f(now)) } }
  })
  await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(500)
  const real = await p.evaluate(() => { const e = window.__camp; window.__draw = e.post.render.bind(e.post); e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }; e.mirror.update = () => {}; e.ripples.update = () => {}; return true })
  const press = async (sel) => { const l = p.locator(sel); if (touch) await l.tap({ timeout: 4000 }); else await l.click({ timeout: 4000 }) }
  const step = async (n = 30) => { await p.evaluate((k) => window.__step(k), n); await p.waitForTimeout(350) }
  const shot = async (n) => { if (!out || !real) return; await p.evaluate(() => { const e = window.__camp, f = e.post.render; e.post.render = window.__draw; window.__step(2); e.post.render = f }); await p.screenshot({ path: `${out}/${id}-${n}.png`, timeout: 90000 }) }
  const problems = []
  const look = async (when) => problems.push(...(await p.evaluate(inspect, touch)).map((x) => `${when}: ${x}`))
  try {
    await press('#btn-enter-camp'); await step(); await look('arrival'); await shot(1)
    await press('#btn-guide-do'); await step(60); await look('pitched'); await shot(2)
    await press('#btn-guide-do'); await step(40); await look('seated'); await shot(3)
    if (!(await p.evaluate(() => !!document.querySelector('.seated-bar')))) problems.push('the second tap did not sit the camper down')
    await press('#btn-guide-do'); await step(20); await shot(4)
    if (!(await p.evaluate(() => !!document.querySelector('.hold-key')))) problems.push('the third tap did not start a marshmallow')
  } catch (e) { problems.push(e.message.split('\n')[0]) }
  report(id, [...new Set(problems), ...errs]); await c.close()
}
await b.close(); process.exit(bad ? 1 : 0)
