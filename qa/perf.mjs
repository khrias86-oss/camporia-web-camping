// Relative cost of a frame on a software GPU: compare runs on the same machine, not with a real phone.
//   node qa/perf.mjs http://127.0.0.1:5174/ [outPrefix]
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const out = process.argv[3]
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const run = async (w, h, dsf, frames, label, quality, shot) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, hasTouch: true, isMobile: true })
  const p = await c.newPage()
  await p.addInitScript(() => {
    const q = new Map(); let id = 1, now = 1000
    const real = performance.now.bind(performance); window.__real = real
    window.requestAnimationFrame = (f) => (q.set(id, f), id++); window.cancelAnimationFrame = (i) => q.delete(i)
    performance.now = () => now
    window.__step = (n = 1, dt = 16.7) => { for (let i = 0; i < n; i++) { now += dt; const c = [...q.values()]; q.clear(); c.forEach((f) => f(now)) } }
    let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  })
  await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(500)
  const r = await p.evaluate(async ([frames, quality]) => {
    const { useGameStore: s } = await import('/src/store/gameStore.ts')
    const e = window.__camp, g = () => s.getState()
    g().setQuality(quality); g().enterWorld('mountain'); g().setHour(20.6)
    await new Promise((r) => setTimeout(r, 50)); e.applyRecommendedPreset(); window.__step(40)
    const gl = e.renderer.getContext(), px = new Uint8Array(4)
    const flush = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    flush()
    let sets = 0; const off = s.subscribe(() => sets++)
    const t = window.__real(); window.__step(frames); flush(); const ms = (window.__real() - t) / frames
    off()
    const i = e.renderer.info; i.autoReset = false; i.reset(); window.__step(8); const calls = Math.round(i.render.calls / 8), tris = Math.round(i.render.triangles / 8); i.autoReset = true
    return { msPerFrame: +ms.toFixed(1), storeWritesPerSec: Math.round((sets / frames) * 60), calls, tris, tex: i.memory.textures, canvas: [e.renderer.domElement.width, e.renderer.domElement.height] }
  }, [frames, quality])
  console.log(label, JSON.stringify(r))
  if (shot && out) await p.screenshot({ path: `${out}.png`, timeout: 120000 })
  await c.close()
}
await run(32, 48, 1, 240, 'cpu  (tiny screen)   ', 'standard')
await run(393, 700, 1.5, 10, 'gpu  (phone, 1.5x)   ', 'standard', true)
await b.close()
