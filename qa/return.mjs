// Is there a reason to come back? Seven days of postcards, the almanac, and the stories after the last level.
//   node qa/return.mjs http://127.0.0.1:5174/ [outDir]
import { chromium } from 'playwright'
import { inspect } from './inspect.mjs'
const base = process.argv[2] ?? 'http://127.0.0.1:5174/'
const out = process.argv[3]
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (id, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${note}`) }
const settled = { warmth: 1100, guide: { off: 1 }, fishLog: { mackerel: 30 }, booksRead: ['lamp_keeper'] }

async function camp(w, h, touch, date, progress = settled) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, timezoneId: 'Asia/Seoul' })
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(e.message))
  await p.clock.setFixedTime(new Date(date))
  await p.addInitScript((save) => {
    if (!localStorage.getItem('camporia_progress_v1')) localStorage.setItem('camporia_progress_v1', JSON.stringify(save))
    const q = new Map(); let n = 1, now = 1000
    window.requestAnimationFrame = (f) => (q.set(n, f), n++); window.cancelAnimationFrame = (i) => q.delete(i); performance.now = () => now
    window.__step = (k = 1, dt = 33) => { for (let i = 0; i < k; i++) { now += dt; const l = [...q.values()]; q.clear(); l.forEach((f) => f(now)) } }
  }, progress)
  p.enter = async () => {
    await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(500)
    await p.evaluate(() => { const e = window.__camp; e.post.render = () => { e.scene.updateMatrixWorld(); e.cameraRig.camera.updateMatrixWorld() }; e.mirror.update = () => {}; e.ripples.update = () => {} })
    await p.press('#btn-enter-camp'); await p.step()
  }
  p.press = (sel) => (touch ? p.locator(sel).tap({ timeout: 5000 }) : p.locator(sel).click({ timeout: 5000 }))
  p.step = async (n = 30) => { await p.evaluate((k) => window.__step(k), n); await p.waitForTimeout(350) }
  p.shot = (n) => out && p.screenshot({ path: `${out}/${n}.png`, timeout: 90000 })
  p.saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('camporia_progress_v1')))
  p.done = () => c.close()
  return p
}
const store = (p, fn, arg) => p.evaluate(`(async (arg) => { const { useGameStore: g } = await import('/camporia-web-camping/src/store/gameStore.ts').catch(() => import('/src/store/gameStore.ts')); const { emitCampEvent: emit } = await import('/src/game/campEvents.ts').catch(() => import('/camporia-web-camping/src/game/campEvents.ts')); return (${fn})(g, emit, arg) })(${JSON.stringify(arg ?? null)})`)

// Seven mornings in a row
const p = await camp(390, 844, true, '2027-01-04T08:00:00+09:00')
const lines = []
for (let d = 0; d < 7; d++) {
  await p.clock.setFixedTime(new Date(Date.UTC(2027, 0, 3 + d, 23)))
  await p.enter()
  lines.push(await p.locator('#postcard p').innerText().catch(() => ''))
  if (d === 0) { const wrong = await p.evaluate(inspect, true); check('the card fits a phone', !wrong.length, wrong.join(' | ')); await p.shot('card') }
}
check('seven days, seven cards', new Set(lines.filter(Boolean)).size === 7, lines.map((l) => l.split('\n')[0]).join(' / '))
await p.press('#btn-postcard-go'); await p.step(40)
check('the card goes away once answered', (await p.locator('#postcard').count()) === 0)
await p.press('#btn-camp-progress'); await p.step(2); await p.shot('notes')
check('its wish stays in the notes', (await p.locator('#postcard-note').innerText()).includes('0/'), (await p.locator('#postcard-note').innerText()).replace(/\n/g, ' '))
check('after the last level there is a next page', (await p.locator('#camp-stories').innerText()).includes('다음 장'))
await p.press('.camp-progress-close')
check('nothing broke', !p.errs.length, p.errs.join(' | '))
await p.enter()
check('an answered card does not come back the same day', (await p.locator('#postcard').count()) === 0)

// The stories, by doing what they ask
for (const [set, event] of [[{ biomeId: 'mountain', hour: 22, weather: 'clear' }, { type: 'waved' }], [{ biomeId: 'mountain', hour: 13, weather: 'rain' }, { type: 'fire_stoked' }], [{ biomeId: 'mountain', hour: 23, weather: 'clear' }, { type: 'sky_gazed' }]]) {
  await store(p, `(g, emit, a) => { if (g.getState().biomeId !== a.set.biomeId) g.getState().setBiome(a.set.biomeId); g.getState().setWeather(a.set.weather); g.getState().setHour(a.set.hour); emit(a.event) }`, { set, event })
  await p.step(5)
  const page = await p.locator('#story-page').innerText().catch(() => '')
  check(`a page opens for ${event.type}`, page.length > 40, page.split('\n').slice(0, 3).join(' · ').slice(0, 60))
  await p.shot(`story-${event.type}`)
  await p.press('#btn-story-ok').catch(() => {})
}
check('the camper is called by the story', (await p.locator('.camp-progress-text strong').innerText()) === '등불 길잡이')
check('and it is saved', (await p.saved()).stories?.lantern_path === 3)
await p.done()

for (const [id, w, h, touch] of [['phone', 390, 844, true], ['phone-small', 360, 640, true], ['phone-sideways', 844, 390, true], ['tablet', 820, 1180, true], ['pc', 1280, 800, false]]) {
  const q = await camp(w, h, touch, '2027-01-04T08:00:00+09:00')
  await q.enter()
  await store(q, `(g) => g.getState().setActiveModal('journal')`); await q.step(2)
  await q.press('#tab-journal-almanac'); await q.step(2)
  const wide = await q.evaluate(() => { const m = document.querySelector('#modal-journal'); return [...m.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(), k = m.getBoundingClientRect(); return r.width && (r.right > k.right + 1 || r.left < k.left - 1) }).map((e) => e.className || e.tagName) })
  const pages = []
  for (const s of ['postcards', 'fish', 'stars', 'books', 'brews', 'souvenirs']) { await q.press(`#almanac-${s}`); pages.push(await q.locator('#almanac .moment-badge').count()) }
  check(`the almanac fits ${id}`, !wide.length && pages.every(Boolean), `${pages.join('/')} ${[...new Set(wide)].join(' ')}`)
  await q.press('#almanac-fish'); await q.shot(`almanac-${id}`)
  await q.done()
}

const quiet = await camp(390, 844, true, '2027-01-04T08:00:00+09:00', { ...settled, postcardsOff: true })
await quiet.enter()
check('no cards for those who asked for none', (await quiet.locator('#postcard').count()) === 0)
await quiet.done()
await b.close(); process.exit(bad ? 1 : 0)
