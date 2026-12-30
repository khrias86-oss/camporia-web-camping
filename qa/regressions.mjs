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
    const e = window.__camp; e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }; e.mirror.update = () => {}; e.ripples.update = () => {}
    useGameStore.getState().enterWorld(biome); await window.__wait(30); e.applyRecommendedPreset(); window.__step(40); await window.__wait(30)
    window.__g = () => useGameStore.getState()
    window.__use = (k) => { const i = window.__g().biomeGearMap[window.__g().biomeId].find((x) => x.itemId === k); e.interactWithGear(i.instanceId, k); window.__step(3) }
    window.__key = (code, up) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true })); if (up) window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true })) }
  }, biome)
  return p
}
const only = process.env.ONLY && new RegExp(process.env.ONLY)
const run = async (id, fn, biome) => { if (only && !only.test(id)) return; const p = await open(biome); const r = await p.evaluate(fn).catch((e) => ({ err: e.message.split('\n')[0] })); report(id, r === true && !p.errs.length, [r, p.errs]); await p.context().close() }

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
  const g = window.__g; g().setActiveActivity('biome_game'); g().setActiveWorldGame('pebble'); for (let i = 0; i < 900 && !window.__camp.worldGames.isAtStage('pebble', window.__camp.player.position); i++) window.__step(1); window.__step(60); const c = window.__camp.renderer.domElement
  const ev = (t, y, el = window) => el.dispatchEvent(new PointerEvent(t, { pointerId: 4, clientX: 210, clientY: y, pointerType: 'touch', button: 0, bubbles: true }))
  ev('pointerdown', 620, c); for (let y = 600; y > 340; y -= 30) { window.__step(1, 14); ev('pointermove', y) } ev('pointerup', 340); window.__step(2)
  const flying = g().actionInFlight; window.__step(200); return flying && !g().actionInFlight && (g().biomeBestScores.mountain ?? 0) >= 6
})
await run('no-stone-flies-from-an-empty-bank', () => {
  const g = window.__g, e = window.__camp; g().setActiveActivity('biome_game'); g().setActiveWorldGame('pebble'); window.__step(2)
  e.player.position.set(-6, e.player.position.y, 5); e.triggerWorldGameAction('pebble', 1); window.__step(3)
  return !g().actionInFlight && !e.worldGames.getPebblePosition()
})
for (const [mode, camp, hour, weather] of [['fireflies', 'mountain', 21, 'clear'], ['clover', 'mountain', 13, 'clear'], ['sakura_petals', 'sakura', 15, 'clear'], ['meteors', 'space', 12, 'clear'], ['snowflakes', 'antarctica', 12, 'snow']]) await run(`hands-gather-${mode}`, `(() => {
  const g = window.__g, e = window.__camp; g().setHour(${hour}); g().setWeather('${weather}'); g().setActiveActivity('biome_game'); g().setActiveWorldGame('${mode}'); window.__step(60)
  const at = () => { const v = e.player.hands.palmAt(e.player.position.clone()); return v.sub(e.player.position) }
  let last = at(), jump = 0, near = 9, far = 0
  for (let i = 0; i < 300; i++) {
    if (i < 78 && i % 6 === 0) { g().setActiveScenario(null); e.triggerWorldGameAction('catch') }
    window.__step(1, 16); const now = at(); jump = Math.max(jump, now.distanceTo(last)); last = now
    const r = Math.hypot(now.x, now.z); if (i > 20 && i < 90) { near = Math.min(near, r); far = Math.max(far, r) }
  }
  const score = g().worldGameScore, jar = e.player.hands.jar.group.visible
  return (score === 13 && jump < 0.18 && jar === false) || { score, jump, near, far, jar }
})()`, camp)
await run('the-canyon-answers-from-the-rim', () => {
  const g = window.__g, e = window.__camp; g().setActiveActivity('biome_game'); g().setActiveWorldGame('echo'); e.triggerWorldGameAction('echo', 1); const early = g().worldGameScore
  for (let i = 0; i < 900 && !e.worldGames.isAtStage('echo', e.player.position); i++) window.__step(1)
  for (let i = 0; i < 3; i++) { e.triggerWorldGameAction('echo', 1); window.__step(20) }
  return early === 0 && g().worldGameScore === 3 && g().worldRewards.canyon?.includes('canyon_harp') || { early, now: g().worldGameScore }
}, 'canyon')
for (const [camp, x, z, yaw] of [['sakura', -7.4, -1.5, -1.6], ['beach', 1, -9.5, Math.PI], ['mountain', 8.6, 4, 1.7]]) await run(`water-holds-back-and-answers-${camp}`, `(() => {
  const e = window.__camp, seen = []; const press = e.ripples.press.bind(e.ripples); e.ripples.press = (...a) => { seen.push(a); press(...a) }
  e.player.position.set(${x}, e.walkHeight(${x}, ${z}), ${z}); e.cameraRig.setYawPitch(${yaw}, -0.2); window.__key('KeyW'); let deepest = 0, slowest = 9
  for (let i = 0; i < 120; i++) { window.__step(1); deepest = Math.max(deepest, e.player.depth); if (e.player.depth > 0.5 && e.player.currentSpeed > 0.5) slowest = Math.min(slowest, e.player.currentSpeed) }
  return (deepest > 0.4 && deepest < 0.95 && slowest < 2.6 && seen.length > 40) || { deepest, slowest, n: seen.length }
})()`, camp)
await run('nobody-steps-off-the-cliff', async () => {
  const { canyonEdge } = await import('/src/engine/biomes/canyonLand.ts'); const e = window.__camp; e.cameraRig.setYawPitch(Math.PI, -0.2); window.__key('KeyW'); window.__key('ShiftLeft')
  // The camp is a summit: run at the drop on every side of it
  for (let i = 0; i < 1200; i++) { window.__step(1); if (i % 60 === 0) e.cameraRig.setYawPitch(Math.PI + i / 170 + Math.sin(i) * 0.5, -0.2); const p = e.player.position; if (canyonEdge(p.x, p.z) < 0.5 || p.y < -5) return { x: p.x, y: p.y, z: p.z } }
  return true
}, 'canyon')
await run('gear-from-an-older-landscape-stands-on-the-ground', async () => {
  const e = window.__camp, st = window.__s, g = () => st.getState(); const at = (x, z) => ({ instanceId: `old_${x}`, itemId: 'chair', x, y: 1.7, z, rotY: 0, placedAt: 1 })
  st.setState((s) => ({ biomeGearMap: { ...s.biomeGearMap, canyon: [at(20, 4), at(-1, 21), at(2, 2)] } })); g().setBiome('mountain'); window.__step(3); g().setBiome('canyon'); window.__step(3)
  const now = g().biomeGearMap.canyon; return now.length === 3 && now.every((i) => e.activeBiome.canWalkAt(i.x, i.z) && Math.abs(i.y - e.walkHeight(i.x, i.z)) < 0.13) && now[2].x === 2 || now
}, 'canyon')
for (const camp of ['mountain', 'beach', 'canyon', 'sakura', 'cloud-sea', 'antarctica', 'space']) await run(`animal-walks-around-things-${camp}`, async () => {
  const { sceneSolids, gearSolids } = await import('/src/engine/solids.ts'); const e = window.__camp, v = e.visitor; let worst = { gap: 9 }, went = 0, last = v.getPosition().clone()
  for (let i = 0; i < 3500; i++) {
    window.__step(1); const p = v.getPosition(); went += Math.min(1, p.distanceTo(last)); last.copy(p)
    for (const s of [...sceneSolids(), ...window.__g().biomeGearMap[window.__g().biomeId].flatMap((g) => gearSolids(g))]) { const gap = Math.hypot(p.x - s.x, p.z - s.z) - s.r; if (gap < worst.gap) worst = { gap, x: s.x, z: s.z, r: s.r } }
  }
  return (worst.gap > -0.03 && went > 6) || { ...worst, went }
}, camp)
await b.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
