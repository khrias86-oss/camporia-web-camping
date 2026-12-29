// Every screen of the game on folding phones in every posture, and folding and unfolding in the middle of a visit.
// Sizes are what is left of each display once the browser has drawn its own bars.
//   node qa/screens.mjs http://127.0.0.1:5174/ [outDir] [only]
import { chromium } from 'playwright'
import { inspect } from './inspect.mjs'
const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const out = process.argv[3]
const only = (process.argv[4] || process.env.SCREENS) && new RegExp(process.argv[4] || process.env.SCREENS)
const SCREENS = [
  ['duo-closed-app', 466, 678], ['duo-closed', 466, 548], ['duo-closed-side', 678, 398], ['duo-open', 951, 580], ['duo-open-upright', 669, 830],
  ['fold8-closed', 416, 545], ['fold8-closed-app', 436, 689], ['fold8-open', 816, 510], ['fold8-open-wide', 924, 590], ['fold8-half', 459, 590],
  ['fold7-closed', 412, 820], ['fold7-open', 750, 720], ['fold7-open-app', 984, 1092], ['fold7-half', 372, 720],
  ['trifold-open', 1080, 690], ['trifold-upright', 792, 960], ['flip7', 411, 830], ['flip7-half', 411, 474], ['flip7-cover', 361, 300],
]
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let bad = 0
for (const [id, w, h] of SCREENS) {
  if (only && !only.test(id)) continue
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })
  const p = await c.newPage()
  const wrong = []
  p.on('pageerror', (e) => wrong.push(e.message))
  await p.addInitScript(() => {
    const q = new Map(); let n = 1, now = 1000
    window.requestAnimationFrame = (f) => (q.set(n, f), n++); window.cancelAnimationFrame = (i) => q.delete(i); performance.now = () => now
    window.__step = (k = 1, dt = 33) => { for (let i = 0; i < k; i++) { now += dt; const l = [...q.values()]; q.clear(); l.forEach((f) => f(now)) } }
  })
  await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(450)
  await p.evaluate(async () => {
    const e = window.__camp; window.__draw = e.post.render.bind(e.post); e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }; e.mirror.update = () => {}; e.ripples.update = () => {}
    window.G = (await import('/src/store/gameStore.ts')).useGameStore
  })
  const look = async (when, shot) => {
    await p.evaluate(() => window.__step(12)); await p.waitForTimeout(420)
    wrong.push(...(await p.evaluate(inspect, true)).map((x) => `${when}: ${x}`))
    if (out && shot) { await p.evaluate(() => { const e = window.__camp, f = e.post.render; e.post.render = window.__draw; window.__step(2); e.post.render = f }); await p.screenshot({ path: `${out}/${id}-${when}.png`, timeout: 90000 }) }
  }
  const go = (fn, arg) => p.evaluate(fn, arg)
  await look('title', true)
  await go(() => document.getElementById('btn-enter-camp').click()); await look('arrival', true)
  await go(() => window.__camp.applyRecommendedPreset()); await look('camp', true)
  await go(() => window.__camp.sitByTheFire()); await look('seated'); await go(() => G.getState().standUp())
  for (const a of ['fire_gaze', 'marshmallow', 'coffee', 'visitor', 'biome_game', 'stargaze', 'wardrobe']) {
    await go((x) => { if (x === 'visitor') window.__camp.openVisitorInteraction(); else if (x === 'coffee') { const t = G.getState().biomeGearMap[G.getState().biomeId].find((g) => g.itemId === 'table'); window.__camp.interactWithGear(t.instanceId, 'table') } else G.getState().setActiveActivity(x) }, a)
    await look(a, a === 'coffee'); await go(() => { G.getState().setActiveActivity(null); G.getState().setFireFocusMode(false) })
  }
  await go(() => { const t = G.getState().biomeGearMap[G.getState().biomeId].find((g) => g.itemId === 'tent'); window.__camp.interactWithGear(t.instanceId, 'tent') }); await look('tent', true)
  await go(() => G.getState().setTentPose('read')); await look('book'); await go(() => G.getState().exitTent())
  for (const m of ['maps', 'journal', 'settings', 'sound']) { const ok = await go((x) => { G.getState().setActiveModal(x); return G.getState().activeModal === x }, m); if (ok) await look(m); await go(() => G.getState().setActiveModal(null)) }
  // Opened or closed in the hand, in the middle of a visit
  await p.setViewportSize({ width: h, height: w }); await p.waitForTimeout(150); await look('turned')
  const fits = await go(() => { const r = window.__camp.renderer.domElement.getBoundingClientRect(); return Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2 })
  if (!fits) wrong.push('the picture did not follow the new shape')
  const list = [...new Set(wrong)]
  if (list.length) bad++
  console.log(`${list.length ? 'FAIL' : 'PASS'}  ${id} ${w}x${h}  ${list.join(' | ')}`)
  await c.close()
}
await b.close(); process.exit(bad ? 1 : 0)
