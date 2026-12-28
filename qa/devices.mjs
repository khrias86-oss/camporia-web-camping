// Real touch and mouse input on phone, tablet and desktop sizes.
//   node qa/devices.mjs http://127.0.0.1:5174/ [outDir]
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const out = process.argv[3]
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const devices = [
  ['iphone', 393, 700, 3, true], ['iphone-land', 750, 340, 3, true],
  ['ipad-mini-port', 744, 1040, 2, true], ['ipad-air-port', 820, 1106, 2, true], ['ipad-air-land', 1180, 746, 2, true],
  ['ipad-pro-land', 1366, 950, 2, true], ['ipad-split', 507, 950, 2, true],
  ['pc-720', 1280, 640, 1, false], ['pc-1080', 1920, 970, 1, false], ['pc-small', 900, 560, 1, false],
]
const pick = process.argv[4]?.split(',')
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let failed = 0
for (const [name, w, h, dsf, touch] of devices) {
  if (pick && !pick.includes(name)) continue
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, hasTouch: touch, isMobile: touch, userAgent: touch && name.startsWith('ipad') ? MAC : undefined })
  const p = await c.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.addInitScript(() => {
    const q = new Map(); let id = 1, now = 1000
    window.requestAnimationFrame = (f) => (q.set(id, f), id++); window.cancelAnimationFrame = (i) => q.delete(i); performance.now = () => now
    window.__step = (n = 1, dt = 33) => { for (let i = 0; i < n; i++) { now += dt; const c = [...q.values()]; q.clear(); c.forEach((f) => f(now)) } }
  })
  await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(500)
  const press = async (x, y) => (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y))
  const hit = async (sel) => {
    const r = await p.evaluate((s) => {
      const el = [...document.querySelectorAll(s)].find((e) => e.offsetParent); if (!el) return null
      const b = el.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2
      const top = document.elementFromPoint(x, y)
      return { x, y, ok: !!top && (el === top || el.contains(top)), inside: b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1, cover: top?.className?.toString().slice(0, 40) }
    }, sel)
    return r
  }
  const notes = []
  const need = (ok, what) => { if (!ok) notes.push(what) }
  await p.evaluate(() => { const e = window.__camp; if (e) window.__real = e.post.render; if (e) e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }; window.__step(3) })
  const enter = await hit('.btn-enter-camp, [class*=enter]')
  need(enter?.ok && enter.inside, 'enter button unreachable ' + JSON.stringify(enter))
  if (enter) await press(enter.x, enter.y)
  await p.waitForTimeout(150)
  const state = () => p.evaluate(async () => { const { useGameStore } = await import('/src/store/gameStore.ts'); window.__s = useGameStore; const s = useGameStore.getState(), e = window.__camp; return { in: s.hasEnteredWorld, act: s.activeActivity, modal: s.activeModal, pos: e.player.position.toArray(), yaw: e.cameraRig.yaw, target: !!e.player.walkTarget, dpr: e.renderer.getPixelRatio(), q: s.quality, mb: Math.round((e.renderer.domElement.width * e.renderer.domElement.height * ((e.post.target.samples || 1) * 12 + 8 + 4 * 2 + 8 * 0.4)) / 1e6) } })
  let s = await state(); need(s.in, 'did not enter')
  await p.evaluate(() => { window.__camp.applyRecommendedPreset(); window.__step(40) }); await p.waitForTimeout(80)
  // Tap the ground → walk
  const before = await state(); await press(w * 0.62, h * 0.62); await p.evaluate(() => window.__step(30))
  s = await state(); need(Math.hypot(s.pos[0] - before.pos[0], s.pos[2] - before.pos[2]) > 0.2 || s.act, 'tap-to-move did nothing')
  await p.evaluate(() => { window.__s.getState().setActiveActivity(null); window.__step(2) })
  // Drag → look around
  if (touch) {
    const cdp = await c.newCDPSession(p)
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
    const y0 = (await state()).yaw
    await T('touchStart', w * 0.7, h * 0.45); for (let i = 1; i <= 8; i++) await T('touchMove', w * 0.7 - i * 14, h * 0.45); await T('touchEnd')
    await p.evaluate(() => window.__step(4)); need(Math.abs((await state()).yaw - y0) > 0.05, 'drag did not turn camera')
    const j = await hit('.joystick-zone')
    need(!!j, 'no joystick on touch device')
    if (j) { const a = (await state()).pos; await T('touchStart', j.x, j.y); await T('touchMove', j.x, j.y - 40); await p.evaluate(() => window.__step(25)); await T('touchEnd'); const z = (await state()).pos; need(Math.hypot(a[0] - z[0], a[2] - z[2]) > 0.3, 'joystick did not move camper') }
  } else {
    const a = await state(); await p.mouse.move(w * 0.7, h * 0.4); await p.mouse.down(); await p.mouse.move(w * 0.55, h * 0.42, { steps: 6 }); await p.mouse.up(); await p.evaluate(() => window.__step(3)); need(Math.abs((await state()).yaw - a.yaw) > 0.03, 'mouse drag did not turn camera')
    await p.keyboard.down('w'); await p.evaluate(() => window.__step(20)); await p.keyboard.up('w'); const z = await state(); need(Math.hypot(a.pos[0] - z.pos[0], a.pos[2] - z.pos[2]) > 0.3, 'W key did not walk')
  }
  // Every visible control must be on screen, uncovered and big enough
  const ui = await p.evaluate((touch) => [...document.querySelectorAll('.camp-app button')].filter((e) => e.offsetParent && !e.closest('.gear-dock, .stage-chips')).map((e) => { const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); const n = e.id || e.innerText.slice(0, 12); if (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1) return n + ' off-screen'; if (!(t && (e === t || e.contains(t)))) return n + ' covered by ' + (t?.className || t?.tagName); if (touch && Math.min(b.width, b.height) < 28) return n + ` tiny ${b.width | 0}x${b.height | 0}`; return null }).filter(Boolean), touch)
  need(!ui.length, 'controls: ' + ui.slice(0, 6).join(', '))
  // The point of the stage interface: whatever you are doing, nothing sits on top of it
  const scenes = ['fire_gaze', 'marshmallow', 'coffee', 'stargaze', 'visitor', 'tent', 'pebble', 'fishing', 'kite', 'fireflies', 'cloud_chime', 'snowman', 'aurora']
  for (const scene of scenes) {
    await p.evaluate((a) => {
      const g = window.__s.getState(), e = window.__camp
      const item = (k) => g.biomeGearMap[g.biomeId]?.find((i) => i.itemId === k)
      if (a === 'fire_gaze') e.interactWithGear(item('firepit').instanceId, 'firepit')
      else if (a === 'coffee') e.interactWithGear(item('table').instanceId, 'table')
      else if (a === 'tent') e.interactWithGear(item('tent').instanceId, 'tent')
      else if (a === 'visitor') e.openVisitorInteraction()
      else if (a === 'marshmallow' || a === 'stargaze') g.setActiveActivity(a)
      else { g.setWeather(a === 'snowman' ? 'snow' : 'clear'); g.setActiveActivity('biome_game'); g.setActiveWorldGame(a) }
      window.__step(2)
    }, scene)
    await p.waitForTimeout(scene === 'fire_gaze' ? 480 : 90)
    const seen = await p.evaluate(() => {
      const free = { l: innerWidth * 0.12, r: innerWidth * 0.88, t: innerHeight * 0.24, b: innerHeight * 0.66 }
      let area = 0; const over = [], bad = []
      for (const el of document.querySelectorAll('.stage *, .hud-topbar, .mobile-topbar, .gear-dock-wrap, .camp-progress')) {
        if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue
        const cs = getComputedStyle(el); if (cs.visibility === 'hidden') continue
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue
        const solid = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || el.tagName === 'BUTTON'
        if (!solid) continue
        const x = Math.min(r.right, free.r) - Math.max(r.left, free.l), y = Math.min(r.bottom, free.b) - Math.max(r.top, free.t)
        if (x > 1 && y > 1) over.push(el.className?.toString().slice(0, 24))
        if (!el.closest('.stage-chips')) { if (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1) bad.push(el.className?.toString().slice(0, 24) + ' off-screen') }
        if (el.matches('button:not(.hold-key)') && Math.min(r.width, r.height) < 38) bad.push(el.id + ' small')
        if (!el.closest('.stage-foot') || el.matches('.stage-chips, .stage-primary')) area += Math.min(r.width, innerWidth) * r.height
      }
      return { over: [...new Set(over)], bad, cover: Math.round((area / innerWidth / innerHeight) * 100), stage: document.querySelector('.stage')?.dataset.stage }
    })
    need(seen.stage, `${scene}: no stage`)
    need(!seen.over.length, `${scene}: covers the action (${seen.over.join('+')})`)
    need(!seen.bad.length, `${scene}: ${seen.bad.join('+')}`)
    if (process.env.VERBOSE) console.log('   ', name, scene, seen.cover + '%')
    await p.evaluate(() => { const g = window.__s.getState(); if (g.cameraMode === 'tent_rest') g.exitTent(); g.setActiveActivity(null); g.setActiveScenario(null); window.__step(1) })
  }
  await p.waitForTimeout(60)
  // Contained faults are still faults
  const logged = await p.evaluate(async () => (await import('/src/diagnostics/errorLog.ts')).readErrorLog().map((e) => `[${e.source}] ${e.message} x${e.count}`))
  need(!logged.length, 'error log: ' + logged.join(' | '))
  const gear = await p.evaluate(() => { const e = window.__camp; return [...e.unpack.nodes.values()].filter((n) => !n.root.parent || n.root.scale.x < 0.9).length + '/' + e.unpack.nodes.size })
  need(gear.startsWith('0/') && !gear.endsWith('/0'), 'gear missing ' + gear)
  need(!errs.length, errs.join('|'))
  if (notes.length) failed++
  console.log(`${notes.length ? 'FAIL' : 'PASS'}  ${name.padEnd(15)} ${s.q} ${s.dpr}x  framebuffers≈${s.mb}MB  ${notes.join(' ; ')}`)
  if (out) await p.evaluate(() => { window.__camp.post.render = window.__real; window.__step(2) })
  if (out) await p.screenshot({ path: `${out}/dev_${name}.jpg`, type: 'jpeg', quality: 80, timeout: 120000 }).catch(() => {})
  await c.close()
}
await b.close(); process.exit(failed ? 1 : 0)
