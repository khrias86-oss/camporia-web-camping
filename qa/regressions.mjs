// One check for each defect an independent review found in 4.1. Needs a dev server and Playwright.
//   node qa/regressions.mjs http://127.0.0.1:5174/
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let bad = 0
const report = (id, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${ok ? '' : JSON.stringify(d)}`) }
async function open(biome = 'mountain', storage) {
  const c = await b.newContext({ viewport: { width: 420, height: 800 }, hasTouch: true, isMobile: true })
  const p = await c.newPage()
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message))
  await p.addInitScript(() => {
    const q = new Map(); let id = 1, now = 1000
    window.requestAnimationFrame = (f) => (q.set(id, f), id++); window.cancelAnimationFrame = (i) => q.delete(i); performance.now = () => now
    window.__step = (n = 1, dt = 33) => { for (let i = 0; i < n; i++) { now += dt; const c = [...q.values()]; q.clear(); c.forEach((f) => f(now)) } }
    window.__wait = (ms) => new Promise((r) => setTimeout(r, ms))
  })
  if (storage) await p.addInitScript((s) => { for (const k in s) if (!sessionStorage[k]) { localStorage.setItem(k, s[k]); sessionStorage[k] = 1 } }, storage)
  await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(400)
  await p.evaluate(async (biome) => {
    const { useGameStore } = await import('/src/store/gameStore.ts'); window.__s = useGameStore
    const e = window.__camp; e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }
    useGameStore.getState().enterWorld(biome); await window.__wait(30); e.applyRecommendedPreset(); window.__step(40); await window.__wait(30)
    window.__g = () => useGameStore.getState()
    window.__use = (k) => { const i = window.__g().biomeGearMap[window.__g().biomeId].find((x) => x.itemId === k); e.interactWithGear(i.instanceId, k); window.__step(3) }
    window.__key = (code, up) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true })); if (up) window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true })) }
  }, biome)
  return p
}
const run = async (id, fn, biome) => { const p = await open(biome); const r = await p.evaluate(fn).catch((e) => ({ err: e.message.split('\n')[0] })); report(id, r === true && !p.errs.length, [r, p.errs]); await p.context().close() }

{ // A crash must not change what the player chose
  const p = await open('mountain', { camporia_boot: 'starting', camporia_save_v2: JSON.stringify({ quality: 'high' }) })
  const r = await p.evaluate(() => { const g = window.__g(); return { now: g.quality, saved: JSON.parse(localStorage.camporia_save_v2).quality } })
  report('light-start-is-for-one-visit', r.now === 'low' && r.saved === 'high', r); await p.context().close()
}
await run('long-press-while-resting-keeps-the-tent', async () => {
  window.__use('tent'); window.__g().setTentPose('lie'); window.__step(30)
  const c = window.__camp.renderer.domElement; c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 200, clientY: 400, pointerType: 'touch', button: 0, bubbles: true }))
  await window.__wait(800); window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 200, clientY: 400, pointerType: 'touch', button: 0 }))
  return window.__g().cameraMode === 'tent_rest' && window.__g().biomeGearMap.mountain.some((i) => i.itemId === 'tent')
})
await run('packing-the-tent-under-you-lets-you-out', () => { window.__use('tent'); window.__g().setTentPose('lie'); window.__g().toggleTentRoof(); window.__g().removePlacedGear(window.__g().restingTentId); window.__step(5); const g = window.__g(); return g.cameraMode === 'third_person' && g.activeActivity === null && g.tentPose === 'door' && !g.tentRoofOpen })
await run('new-preset-while-inside-is-safe', () => { window.__use('tent'); window.__camp.applyRecommendedPreset(); window.__step(5); const g = window.__g(); return g.cameraMode === 'third_person' && !g.restingTentId && !g.activeActivity })
await run('new-preset-while-brewing-moves-the-cup', () => { window.__use('table'); window.__camp.applyRecommendedPreset(); window.__step(5); return window.__g().activeActivity === 'coffee' && window.__camp.director.coffee.active })
await run('walking-away-closes-the-close-up', () => { window.__use('table'); window.__key('KeyS'); window.__step(30); window.__key('KeyS', true); return window.__g().activeActivity === null })
await run('marshmallow-by-keyboard', () => { window.__g().setActiveActivity('marshmallow'); window.__step(2); window.__key('Space'); window.__step(30); const v = window.__g().marshmallowRoast; window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })); window.__step(20); return v > 10 && !window.__g().roasting && Math.abs(window.__g().marshmallowRoast - v) < 1 })
await run('photo-from-the-tent-returns-to-the-tent', () => { window.__use('tent'); window.__key('KeyP', true); const mid = window.__g().cameraMode; window.__key('KeyP', true); return mid === 'photo' && window.__g().cameraMode === 'tent_rest' && window.__g().activeActivity === 'tent' })
await run('rereading-gives-no-warmth', async () => { const { useProgressStore: P } = await import('/src/store/progressStore.ts'); P.setState({ wishes: [] }); P.getState().finishBook('soup'); const w = P.getState().warmth; for (let i = 0; i < 5; i++) P.getState().finishBook('soup'); return P.getState().warmth === w })
await run('leaving-a-game-early-keeps-its-story', () => { const g = window.__g; g().setActiveActivity('biome_game'); g().setActiveWorldGame('fishing'); window.__step(10); window.__camp.worldCallbacks.onTriggerScenario({ id: 'x', emoji: '', title: 't', prompt: 'p', choices: [] }); g().setActiveActivity(null); window.__step(120); return g().activeScenario?.id === 'x' }, 'beach')
await run('packs-the-table-in-use', () => { const e = window.__camp, g = window.__g; const t = g().biomeGearMap.mountain.find((i) => i.itemId === 'table'); g().addPlacedGear({ ...t, instanceId: 'second', x: t.x + 3 }); window.__step(5); e.interactWithGear('second', 'table'); window.__step(3); e.packGearByType('table'); return g().biomeGearMap.mountain.filter((i) => i.itemId === 'table').every((i) => i.instanceId !== 'second') })
await run('roof-closes-when-you-sit-up', () => { window.__use('tent'); window.__g().setTentPose('lie'); window.__g().toggleTentRoof(); window.__g().setTentPose('door'); return !window.__g().tentRoofOpen })
await run('number-keys-in-the-tent-step-outside', () => { window.__use('tent'); window.__key('Digit5', true); window.__key('Digit5', true); window.__step(2); return window.__g().cameraMode === 'third_person' && !window.__g().restingTentId })
await run('hud-hides-while-lying-on-the-grass', async () => { window.__g().setEmote('lie'); window.__step(5); await window.__wait(900); return getComputedStyle(document.querySelector('.mobile-topbar')).visibility === 'hidden' && !!document.querySelector('#activity-lie') })
await run('controls-rest-and-return', async () => { window.__use('firepit'); await window.__wait(5200); const rested = document.querySelector('.stage').classList.contains('resting'); const c = window.__camp.renderer.domElement; const o = { pointerId: 3, clientX: 200, clientY: 300, pointerType: 'touch', button: 0, bubbles: true }; c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointerup', o)); await window.__wait(100); return rested && !document.querySelector('.stage').classList.contains('resting') })
await run('a-finger-pours-three-star-coffee', () => {
  window.__use('table'); const e = window.__camp, co = e.director.coffee, c = e.renderer.domElement; window.__step(60)
  const send = (t) => { const s = co, a = s.guideAngle + 0.25, r = s.phase === 'bloom' ? 0.1 : s.spec.radius(Math.min(1, s.poured / 9)); const bed = s.rig.bed.position; const v = bed.clone(); v.x += Math.cos(a) * r * s.rig.bedRadius; v.z += (Math.sin(a) * r + 0.22) * s.rig.bedRadius; s.table.localToWorld(v).project(e.cameraRig.camera); const R = c.getBoundingClientRect(); (t === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(t, { pointerId: 9, clientX: R.x + ((v.x + 1) / 2) * R.width, clientY: R.y + ((1 - v.y) / 2) * R.height, pointerType: 'touch', button: 0, bubbles: true })) }
  send('pointerdown'); for (let i = 0; i < 700 && !window.__g().brew.grade; i++) { send('pointermove'); window.__step(1) }
  return window.__g().brew.grade === 3 || { grade: window.__g().brew.grade, p: window.__g().coffeeBrewProgress }
})
await run('a-flick-throws-the-stone', async () => {
  const g = window.__g; g().setActiveActivity('biome_game'); g().setActiveWorldGame('pebble'); window.__step(60); const c = window.__camp.renderer.domElement
  const ev = (t, y, el = window) => el.dispatchEvent(new PointerEvent(t, { pointerId: 4, clientX: 210, clientY: y, pointerType: 'touch', button: 0, bubbles: true }))
  ev('pointerdown', 620, c); for (let y = 600; y > 340; y -= 30) { window.__step(1, 14); ev('pointermove', y) } ev('pointerup', 340); window.__step(2)
  const flying = g().actionInFlight; window.__step(200); return flying && !g().actionInFlight && (g().biomeBestScores.mountain ?? 0) >= 6
})
await b.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
