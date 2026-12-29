// Fault injection for CAMPORIA. Needs a dev server and Playwright (npm i -D playwright).
//   npm run dev -- --port 5174
//   node qa/stress.mjs http://127.0.0.1:5174/ [suite,suite] [seeds]
import { chromium } from 'playwright'

const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null
const seeds = Number(process.argv[4] ?? 6)
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'],
})
const results = []
const report = (id, ok, detail = '') => {
  results.push({ id, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}${detail ? '  ' + String(detail).slice(0, 420) : ''}`)
}
const NOISE = /camporia:webgl|fonts\.g|ERR_|GPU stall|GL Driver|swiftshader|THREE.WebGLRenderer: Context Lost|Context Restored|React DevTools/i

/** Opens the game with a hand-cranked clock, so thousands of frames run in seconds. */
async function open({ storage, init, touch = false, w = 420, h = 760, dsf = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: dsf })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !NOISE.test(m.text()) && errors.push(m.text().slice(0, 300)))
  await page.addInitScript(() => {
    const q = new Map()
    let id = 1
    let now = 1000
    window.requestAnimationFrame = (f) => (q.set(id, f), id++)
    window.cancelAnimationFrame = (i) => q.delete(i)
    performance.now = () => now
    window.__step = (n = 1, dt = 33) => {
      for (let i = 0; i < n; i++) {
        now += dt
        const c = [...q.values()]
        q.clear()
        c.forEach((f) => f(now))
      }
    }
  })
  if (storage) await page.addInitScript((s) => { for (const k in s) localStorage.setItem(k, s[k]) }, storage)
  if (init) await page.addInitScript(init)
  await page.goto(base, { waitUntil: 'load' })
  await page.waitForTimeout(500)
  return { page, errors, close: () => ctx.close() }
}
/** Enters a camp and makes rendering free, keeping transforms live. */
const enter = (page, biome = 'mountain', render = false) =>
  page.evaluate(async ([biome, render]) => {
    const { useGameStore } = await import('/src/store/gameStore.ts')
    window.__s = useGameStore
    const e = window.__camp
    if (!e) throw new Error('engine never started')
    if (!render) (e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }, (e.mirror.update = () => {}), (e.ripples.update = () => {}))
    useGameStore.getState().enterWorld(biome)
    await new Promise((r) => setTimeout(r, 30))
    window.__step(5)
  }, [biome, render])
const alive = (page) => page.evaluate(() => (document.querySelector('#root')?.innerText ?? '').trim().length > 10)

const suites = {
  async save() {
    const gear = (o) => ({ instanceId: 'a', itemId: 'chair', x: 2, y: 0, z: 2, rotY: 0, placedAt: 1, ...o })
    const S = 'camporia_save_v2'
    const P = 'camporia_progress_v1'
    const cases = {
      'broken-json': { [S]: '{oops', [P]: '[[' },
      'json-null': { [S]: 'null', [P]: 'null' },
      'json-number': { [S]: '7', [P]: '7' },
      'gear-map-array-of-null': { [S]: JSON.stringify({ biomeGearMap: { mountain: null } }) },
      'gear-unknown-id': { [S]: JSON.stringify({ biomeGearMap: { mountain: [gear({ itemId: 'spaceship' })] } }) },
      'gear-nan': { [S]: JSON.stringify({ biomeGearMap: { mountain: [gear({ x: null, z: 'a' })] } }) },
      'gear-duplicate-ids': { [S]: JSON.stringify({ biomeGearMap: { mountain: [gear(), gear({ x: -2 })] } }) },
      'wrong-types': { [S]: JSON.stringify({ journal: 'x', discoveredConstellations: 4, animalBonds: null, worldRewards: [], cozyMoments: {}, audioVolumes: null, quality: 'ultra', outfit: 5, cairnTiers: 'many', snowmanStyle: 'zz' }) },
      'outfit-unknown': { [S]: JSON.stringify({ outfit: { hat: 'crown', jacketColor: null } }) },
      'rewards-unknown': { [S]: JSON.stringify({ worldRewards: { mountain: ['nope', null] } }) },
      'progress-wrong-types': { [P]: JSON.stringify({ warmth: 'hot', wishes: null, bestStars: null, fishLog: null }) },
      'progress-nan': { [P]: JSON.stringify({ warmth: null, wishes: [{ id: 'settle', got: null }], fishLog: { mackerel: 'big' } }) },
    }
    for (const [name, storage] of Object.entries(cases)) {
      const g = await open({ storage })
      let note = ''
      try {
        await enter(g.page)
        note = await g.page.evaluate(async () => {
          const { useProgressStore } = await import('/src/store/progressStore.ts')
          const g = window.__s.getState()
          g.setActiveModal('journal'); await new Promise((r) => setTimeout(r, 60)); g.setActiveModal(null)
          document.querySelector('#btn-camp-progress')?.click()
          window.__camp.applyRecommendedPreset(); useProgressStore.getState().addWarmth(5)
          window.__step(40); await new Promise((r) => setTimeout(r, 60))
          const p = window.__camp.player.position
          const bad = []
          if (![p.x, p.y, p.z].every(Number.isFinite)) bad.push('player NaN')
          if (!Number.isFinite(useProgressStore.getState().warmth)) bad.push('warmth ' + useProgressStore.getState().warmth)
          if (/NaN|undefined/.test(document.body.innerText)) bad.push('NaN/undefined on screen')
          if (!Number.isFinite(window.__s.getState().audioVolumes?.master)) bad.push('volume')
          return bad.join(', ')
        })
      } catch (e) { note = e.message.split('\n')[0] }
      const ok = !note && !g.errors.length && (await alive(g.page))
      report('save/' + name, ok, [note, ...new Set(g.errors)].filter(Boolean).join(' | '))
      await g.close()
    }
  },

  async storage() {
    for (const [name, init] of [
      ['quota-full', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') } }],
      ['blocked', () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } }) }],
    ]) {
      const g = await open({ init })
      let note = ''
      try {
        await enter(g.page)
        note = await g.page.evaluate(async () => {
          window.__camp.applyRecommendedPreset(); window.__step(60)
          window.__s.getState().setQuality('low'); window.__step(5)
          return window.__s.getState().biomeGearMap.mountain?.length > 3 ? '' : 'gear missing'
        })
      } catch (e) { note = e.message.split('\n')[0] }
      report('storage/' + name, !note && !g.errors.length && (await alive(g.page)), [note, ...new Set(g.errors)].join(' | '))
      await g.close()
    }
  },

  async webgl() {
    let g = await open({ init: () => {
      const real = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : real.call(this, t, ...a) }
    } })
    const text = await g.page.evaluate(() => document.body.innerText.trim())
    report('webgl/unavailable-explains-itself', /WebGL|그래픽/.test(text), text.slice(0, 80) || 'blank white page')
    await g.close()

    g = await open({ w: 200, h: 200 })
    await enter(g.page, 'mountain', true)
    const lost = await g.page.evaluate(async () => {
      const e = window.__camp
      e.applyRecommendedPreset(); window.__step(6)
      const gl = e.renderer.getContext()
      const px = () => { const b = new Uint8Array(4 * 25); window.__step(1); gl.readPixels(90, 90, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, b); return b.reduce((n, v, i) => n + (i % 4 < 3 ? v : 0), 0) }
      const before = px()
      const ext = gl.getExtension('WEBGL_lose_context')
      ext.loseContext(); await new Promise((r) => setTimeout(r, 300)); window.__step(3)
      const notice = document.body.innerText.includes('화면을 다시')
      ext.restoreContext(); await new Promise((r) => setTimeout(r, 600)); window.__step(8)
      return { before, notice, stillLost: gl.isContextLost(), after: px(), env: !!e.scene.environment }
    }).catch((e) => ({ err: e.message.split('\n')[0] }))
    report('webgl/context-loss-recovers', !lost.err && !lost.stillLost && lost.notice && lost.after > lost.before * 0.6 && !g.errors.length, JSON.stringify(lost) + [...new Set(g.errors)].join('|'))
    await g.close()

    g = await open()
    await enter(g.page)
    await g.page.evaluate(async () => {
      const host = document.querySelector('.camp-canvas-host')
      host.style.width = '0'; host.style.height = '0'; host.style.position = 'fixed'
      window.dispatchEvent(new Event('resize')); window.__step(10)
      host.removeAttribute('style'); window.dispatchEvent(new Event('resize')); window.__step(10)
    }).catch((e) => g.errors.push(e.message))
    const cam = await g.page.evaluate(() => { const c = window.__camp.cameraRig.camera; return [c.aspect, ...c.position.toArray(), ...c.projectionMatrix.elements].every(Number.isFinite) })
    report('webgl/zero-size-window', cam && !g.errors.length, [...new Set(g.errors)].join('|'))
    await g.close()
  },

  async loop() {
    const g = await open()
    await enter(g.page)
    const r = await g.page.evaluate(async () => {
      const e = window.__camp
      const real = e.visitor.update
      let throwing = 40
      e.visitor.update = function (...a) { if (throwing-- > 0) throw new Error('injected: visitor failed'); return real.apply(this, a) }
      const step = (n) => { for (let i = 0; i < n; i++) try { window.__step(1) } catch { /* browsers report and carry on */ } }
      const t0 = e.elapsed
      const calls = { n: 0 }
      const post = e.post.render
      e.post.render = (...a) => { calls.n++; return post(...a) }
      step(40)
      const drawnWhileFailing = calls.n
      step(20)
      const log = (await import('/src/diagnostics/errorLog.ts').catch(() => null))?.readErrorLog?.() ?? []
      return { ran: e.elapsed > t0, drawnWhileFailing, log: log.map((l) => [l.message, l.count]) }
    })
    report('loop/one-broken-system-keeps-drawing', r.drawnWhileFailing >= 35, JSON.stringify(r))
    report('loop/error-recorded-once-with-count', r.log.length === 1 && r.log[0][1] >= 5, JSON.stringify(r.log))
    await g.close()

    const h = await open()
    await enter(h.page)
    const fps = await h.page.evaluate(() => { window.__step(30, 200); const f = window.__s.getState().fps; window.__step(1, 600000); window.__step(20); return { fps: f, y: window.__camp.player.position.toArray() } })
    report('loop/slow-device-fps-is-truthful', fps.fps <= 8, `5fps device reported as ${fps.fps}fps`)
    report('loop/long-sleep-resume', fps.y.every(Number.isFinite) && !h.errors.length)
    await h.close()

    // Low Power Mode and heat hold Safari at 30 fps. That must never cost sharpness, however long it lasts
    const k = await open({ w: 390, h: 700, dsf: 3 })
    await enter(k.page)
    const sharp = await k.page.evaluate(() => {
      const e = window.__camp
      const dpr = () => e.renderer.getPixelRatio()
      window.__s.getState().setQuality('standard'); window.__step(60, 16.7)
      const out = [dpr()]
      for (let m = 0; m < 5; m++) { window.__step(30 * 60, 33.4); out.push(+dpr().toFixed(2)) }
      return out
    })
    report('loop/steady-30fps-stays-sharp', sharp.at(-1) >= sharp[0] * 0.99, 'pixel ratio per minute ' + sharp.join(' → '))
    await k.close()
  },

  async games() {
    const modes = ['fireflies', 'clover', 'pebble', 'kite', 'fishing', 'sakura_petals', 'cloud_chime', 'aurora', 'meteors', 'rain_chime', 'snowman', 'mist_bell', 'snowflakes']
    const camps = ['mountain', 'beach', 'canyon', 'sakura', 'cloud-sea', 'antarctica', 'space']
    const g = await open()
    await enter(g.page)
    const bad = await g.page.evaluate(async ([modes, camps]) => {
      const bad = []
      const e = window.__camp
      for (const c of camps) for (const m of modes) {
        const g = () => window.__s.getState()
        try {
          g().setBiome(c); g().setActiveActivity('biome_game'); g().setActiveWorldGame(m); window.__step(6)
          for (const a of ['pebble', 'cast', 'reel', 'aurora', 'snowman', 'note', 'catch']) { e.triggerWorldGameAction(a, a === 'note' ? 9 : 0.9); window.__step(3) }
          g().setBiome(camps[(camps.indexOf(c) + 1) % 6]); window.__step(4)
          if (g().activeWorldGame) bad.push(`${c}/${m}: game '${g().activeWorldGame}' still running after leaving camp`)
          if (g().activeScenario) { g().setActiveScenario(null) }
          g().setActiveActivity(null); window.__step(2)
        } catch (x) { bad.push(`${c}/${m}: ${x.message}`) }
      }
      await new Promise((r) => setTimeout(r, 1200)); window.__step(5)
      return bad
    }, [modes, camps])
    report('games/78-combinations-with-mid-game-travel', !bad.length && !g.errors.length, `${bad.length} bad: ${bad.slice(0, 3).join(' ; ')} ${[...new Set(g.errors)].join('|')}`)
    await g.close()
  },

  async leak() {
    const g = await open({ w: 160, h: 160 })
    await enter(g.page, 'mountain', true)
    const r = await g.page.evaluate(async () => {
      const e = window.__camp
      const g = () => window.__s.getState()
      g().setQuality('low')
      const snap = () => ({ geo: e.renderer.info.memory.geometries, tex: e.renderer.info.memory.textures, prog: e.renderer.info.programs.length, kids: e.scene.children.length })
      const lap = () => { for (const b of ['beach', 'canyon', 'sakura', 'cloud-sea', 'antarctica', 'space', 'mountain']) { g().setBiome(b); e.applyRecommendedPreset(); window.__step(3) } }
      lap(); lap(); const a = snap(); lap(); lap(); lap(); const b = snap()
      const gear0 = snap()
      for (let i = 0; i < 12; i++) { for (const it of [...g().biomeGearMap.mountain]) g().removeGear?.(it.instanceId); window.__step(2); e.applyRecommendedPreset(); window.__step(2) }
      return { a, b, gear0, gear1: snap() }
    }).catch((x) => ({ err: x.message }))
    const grow = (p, q) => Object.fromEntries(Object.keys(p ?? {}).map((k) => [k, q[k] - p[k]]))
    const camps = grow(r.a, r.b ?? {})
    const gear = grow(r.gear0, r.gear1 ?? {})
    report('leak/travel-3-laps', !r.err && Object.values(camps).every((v) => v <= 3), JSON.stringify(r.err ?? { first: r.a, growth: camps }))
    report('leak/repack-gear-12x', !r.err && Object.values(gear).every((v) => v <= 3), JSON.stringify(gear))
    await g.close()
  },

  async input() {
    const g = await open({ touch: true })
    await enter(g.page)
    const r = await g.page.evaluate(async () => {
      const e = window.__camp
      const c = e.renderer.domElement
      const ev = (t, id, x, y, el = c) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', button: 0, buttons: t === 'pointerup' ? 0 : 1 }))
      const out = {}
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })); window.__step(10)
      window.dispatchEvent(new Event('blur')); window.__step(5)
      let p = e.player.position.clone(); window.__step(20); out.keyStuck = p.distanceTo(e.player.position) > 0.05
      ev('pointerdown', 1, 200, 300); ev('pointerdown', 2, 260, 300); ev('pointermove', 2, 330, 300); ev('pointercancel', 1, 0, 0); ev('pointercancel', 2, 0, 0)
      out.touchesLeft = e.activeTouches.size; out.cameraHeld = e.cameraPointerId
      const joy = document.querySelector('.joystick-base') ?? document.querySelector('.joystick-zone')
      if (joy) {
        const b = joy.getBoundingClientRect()
        ev('pointerdown', 5, b.x + b.width / 2, b.y + b.height / 2, joy); ev('pointermove', 5, b.x + b.width, b.y, joy); window.__step(10)
        window.__s.getState().setActiveModal('settings'); await new Promise((r) => setTimeout(r, 80)); window.__step(3)
        // The camper glides to a stop over a few centimetres; what matters is that it stops
        window.__step(10); p = e.player.position.clone(); window.__step(30); out.walksBehindModal = p.distanceTo(e.player.position) > 0.05
      }
      return out
    }).catch((x) => ({ err: x.message }))
    report('input/blur-multitouch-joystick', !r.err && !r.keyStuck && !r.touchesLeft && r.cameraHeld === null && !r.walksBehindModal && !g.errors.length, JSON.stringify(r) + g.errors.join('|'))
    await g.close()
  },

  async monkey() {
    for (let seed = 1; seed <= seeds; seed++) {
      const g = await open({ touch: seed % 2 === 0, w: seed % 2 ? 1280 : 390, h: 800 })
      await enter(g.page, ['mountain', 'beach', 'canyon', 'sakura', 'cloud-sea', 'antarctica', 'space'][seed % 7])
      const r = await g.page.evaluate(async (seed) => {
        let a = seed * 2654435761
        const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
        const pick = (l) => l[Math.floor(rnd() * l.length)]
        const e = window.__camp
        const trail = []
        const g = () => window.__s.getState()
        const check = () => {
          const p = e.player.position
          const c = e.cameraRig.camera
          if (![p.x, p.y, p.z, ...c.position.toArray(), c.fov].every(Number.isFinite)) return 'NaN position'
          if (Math.hypot(p.x, p.z) > 60) return 'player left the world'
          const m = document.body.innerText.match(/.{0,20}(NaN|undefined|\[object).{0,20}/)
          if (m) return 'text: ' + m[0]
          if (g().cameraMode === 'seated' && !(g().biomeGearMap[g().biomeId] ?? []).some((i) => i.instanceId === g().seatedChairId)) return 'seated on a chair that is gone'
          if (g().cameraMode === 'tent_rest' && !(g().biomeGearMap[g().biomeId] ?? []).some((i) => i.instanceId === g().restingTentId)) return 'resting in a tent that is gone'
          if (g().activeScenario && g().hasEnteredWorld && !document.querySelector('.scenario-choice, .scenario-card, [class*=scenario]')) return 'scenario open but invisible'
          if (!document.querySelector('.camp-app')) return 'app unmounted'
          return ''
        }
        for (let i = 0; i < 420; i++) {
          const k = rnd()
          let what
          try {
            if (k < 0.5) {
              const b = pick([...document.querySelectorAll('button:not(:disabled)')].filter((x) => x.offsetParent && !/초기화/.test(x.innerText)))
              what = 'click ' + (b?.id || b?.innerText.slice(0, 14) || '?'); b?.click()
            } else if (k < 0.68) {
              const code = pick(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyV', 'KeyE', 'KeyP', 'KeyR', 'KeyQ', 'Escape', 'Space', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit8', 'Digit0', 'Delete'])
              what = 'key ' + code
              const key = code.replace(/^(Key|Digit)/, '').toLowerCase()
              window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); window.__step(3)
              window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true }))
            } else if (k < 0.92) {
              const x = rnd() * innerWidth, y = rnd() * innerHeight
              what = `tap ${x | 0},${y | 0}`
              const o = { pointerId: 1, clientX: x, clientY: y, bubbles: true, button: rnd() < 0.1 ? 2 : 0, pointerType: rnd() < 0.5 ? 'touch' : 'mouse' }
              const el = e.renderer.domElement
              window.dispatchEvent(new PointerEvent('pointermove', o)); el.dispatchEvent(new PointerEvent('pointerdown', o)); window.dispatchEvent(new PointerEvent('pointerup', o))
            } else if (k < 0.96) { const h = rnd() * 24; what = 'hour ' + h.toFixed(1); g().setHour(h) }
            else { what = 'weather'; g().setWeather(pick(['clear', 'rain', 'mist', 'snow'])) }
            trail.push(what)
            window.__step(1 + Math.floor(rnd() * 25))
            if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0))
          } catch (x) { return { i, why: x.message, stack: x.stack?.split('\n').slice(1, 4).join(' '), trail: trail.slice(-6) } }
          const why = check()
          if (why) { await new Promise((r) => setTimeout(r, 30)); window.__step(2); const again = check(); if (again) return { i, why: again, trail: trail.slice(-6) } }
        }
        return null
      }, seed).catch((x) => ({ why: x.message.split('\n')[0] }))
      report(`monkey/seed-${seed}`, !r && !g.errors.length, (r ? JSON.stringify(r) : '') + [...new Set(g.errors)].join(' | '))
      await g.close()
    }
  },
}

for (const [name, run] of Object.entries(suites)) if (!only || only.includes(name)) await run()
await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
