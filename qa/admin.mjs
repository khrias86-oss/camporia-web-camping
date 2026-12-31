// The keeper's page in a real browser, against the real save server's code with an in-memory store.
//   npm run qa -- admin        SHOTS=/tmp/x also keeps pictures
import http from 'node:http'
import { chromium } from 'playwright'
import { createCampServer } from '../server/lib/camp.js'

const SITE = 'http://127.0.0.1:5199'
const KEEPER = 'test-only keeper'
const files = new Map()
let n = 0
const store = {
  read: async (p) => structuredClone(files.get(p) ?? null),
  create: async (p, data) => !files.has(p) && !!files.set(p, { data, etag: `${++n}` }),
  update: async (p, data, etag) => files.get(p)?.etag === etag && !!files.set(p, { data, etag: `${++n}` }),
  remove: async (p) => void files.delete(p),
  list: async (prefix) => [...files].filter(([p]) => p.startsWith(prefix)).map(([path, f]) => ({ path, etag: f.etag, size: JSON.stringify(f.data).length })),
}
const handle = createCampServer({ store, secret: 'test-only-'.repeat(4), origins: [SITE], adminPassword: KEEPER })
const server = http
  .createServer(async (q, r) => {
    const parts = []
    for await (const c of q) parts.push(c)
    const res = await handle(new Request(`http://127.0.0.1:8787${q.url}`, { method: q.method, headers: q.headers, body: parts.length ? Buffer.concat(parts) : undefined }))
    r.writeHead(res.status, Object.fromEntries(res.headers))
    r.end(Buffer.from(await res.arrayBuffer()))
  })
  .listen(8787)
const post = async (body, ip) => (await handle(new Request('http://x/', { method: 'POST', headers: { origin: SITE, 'x-forwarded-for': ip }, body: JSON.stringify(body) }))).json()

const names = ['바위', '토리', '하나둘셋넷다섯여섯일곱여덟', 'Luna_moon', '뭉게', '포포', '코코', 'camper-1986', '솔방울']
for (const [i, name] of names.entries()) {
  const { token } = await post({ action: 'signup', name, password: 'password1' }, `10.0.0.${i}`)
  if (i % 4 !== 3) await post({ action: 'push', token, rev: 0, save: { camp: { biomeGearMap: { mountain: Array(i + 2).fill(1), beach: i % 2 ? [1] : [] }, journal: Array.from({ length: i * 2 }, (_, k) => ({ note: 'x', imageDataUrl: k % 2 ? 'data:' + 'x'.repeat(40000) : undefined })) }, progress: { warmth: i * 140 } } }, 'x')
}
const DAY = 864e5
for (const [i, f] of [...files.values()].entries()) Object.assign(f.data, { createdAt: Date.now() - (i * 9 + 1) * DAY, loginAt: Date.now() - i * 7 * DAY, ...(f.data.savedAt ? { savedAt: Date.now() - i * 5 * DAY - 6e5 } : {}) })

const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const checks = {}
const errs = []
const shot = (p, name) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${name}.png` })
for (const [kind, width, height] of [['phone', 360, 760], ['pc', 1280, 800]]) {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage()
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`${SITE}/admin.html`)
  await p.fill('#desk-password', 'not the password')
  await p.click('#desk-enter')
  checks[`${kind}: a wrong password stays outside`] = (await p.textContent('[role=alert]')).includes('맞지 않아요')
  await shot(p, `${kind}-gate`)
  await p.fill('#desk-password', KEEPER)
  await p.click('#desk-enter')
  await p.waitForSelector('.camper')
  checks[`${kind}: everyone is listed`] = (await p.locator('.camper').count()) === [...files.keys()].filter((k) => k.startsWith('campers/')).length
  await shot(p, `${kind}-desk`)
  checks[`${kind}: nothing sticks out sideways`] = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('button,input,select')].every((e) => e.hidden || (e.getBoundingClientRect().height >= 40 && e.getBoundingClientRect().right <= innerWidth)))
  for (const [t, name] of [['현황', 'trends'], ['운영', 'running']]) {
    await p.getByRole('button', { name: t, exact: true }).click()
    await shot(p, `${kind}-${name}`)
    checks[`${kind}: ${name} fits`] = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  }
  await p.getByRole('button', { name: '캠퍼', exact: true }).click()
  if (kind === 'pc') {
    await p.locator('.camper .head').first().click()
    await shot(p, 'pc-open')
    continue
  }
  const row = (name) => p.locator('.camper', { hasText: name })
  await row('토리').locator('.head').click()
  await row('토리').getByRole('button', { name: '이용 정지' }).click()
  await shot(p, 'phone-sure')
  await row('토리').locator('.sure .danger').click()
  await row('토리').locator('.tag.bad').waitFor()
  checks['a stopped camper cannot sign in'] = (await post({ action: 'login', name: '토리', password: 'password1' }, 'y')).error === 'suspended'
  await row('바위').locator('.head').click()
  await row('바위').getByRole('button', { name: '비밀번호 재발급' }).click()
  await row('바위').locator('.sure .danger').click()
  const temp = await row('바위').locator('.handed code').textContent()
  await row('바위').scrollIntoViewIfNeeded()
  await shot(p, 'phone-reset')
  const last = row('솔방울')
  await last.locator('.head').click()
  await last.getByRole('button', { name: '계정 삭제' }).click()
  checks['deleting waits for the exact name'] = await last.locator('.sure .danger').isDisabled()
  await last.locator('.sure input').fill('솔방울')
  await last.locator('.sure .danger').click()
  await last.waitFor({ state: 'detached' })
  await p.fill('#desk-find', 'luna')
  checks['search finds by part of a name'] = (await p.locator('.camper').count()) === 1
  await p.fill('#desk-find', '')
  await p.reload()
  await p.waitForSelector('.camper')
  checks['a reload keeps the desk open and the changes in place'] = (await p.locator('.camper').count()) === names.length - 1 && (await p.locator('.tag.bad').count()) === 1

  await row('바위').locator('.head').click()
  await row('바위').getByLabel('운영 메모').fill('메모 시험')
  await row('바위').getByRole('button', { name: '메모 저장' }).click()
  await row('바위').locator('.tag.plain').waitFor()
  await p.getByRole('button', { name: '운영', exact: true }).click()
  await p.fill('#notice-text', '오늘 밤 11시부터 10분쯤 점검이 있어요. 기기에 있는 캠프는 그대로예요.')
  await p.click('#notice-on')
  await p.waitForSelector('.live')
  await p.click('#signups')
  await p.getByText('새 가입을 받지 않고 있어요').waitFor()
  await shot(p, 'phone-running')
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('#csv')])
  checks['the list downloads'] = file.suggestedFilename().endsWith('.csv')
  for (const [w, h] of [[360, 640], [700, 640], [390, 844]]) {
    const v = await (await b.newContext({ viewport: { width: w, height: h } })).newPage()
    await v.addInitScript(() => { window.requestAnimationFrame = () => 0 })
    await v.goto(SITE)
    await v.waitForSelector('#notice')
    await v.waitForTimeout(700)
    await shot(v, `notice-${w}`)
    checks[`the notice leaves the start button in reach at ${w}x${h}`] = await v.evaluate(() => { const r = document.getElementById('btn-enter-camp').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.bottom <= innerHeight && !!e?.closest('#btn-enter-camp') })
    await v.click('#btn-notice-away')
    await v.reload()
    await v.waitForTimeout(1200)
    checks[`a notice put away stays away at ${w}`] = (await v.locator('#notice').count()) === 0
    await v.close()
  }

  // The camper's side: in with the handed-out password, then a new one of their own, all through the game's own panel
  const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  g.on('pageerror', (e) => errs.push(e.message))
  await g.addInitScript(() => { window.requestAnimationFrame = () => 0 })
  await g.goto(SITE)
  await g.click('#btn-title-account')
  await g.fill('#account-name', '바위')
  await g.fill('#account-password', temp)
  await g.click('#btn-account-submit')
  await g.waitForSelector('#btn-renew')
  checks['the game asks to replace a temporary password'] = await g.getByText('임시 비밀번호로 들어왔어요').isVisible()
  await shot(g, 'game-temp')
  await g.click('#btn-renew')
  await g.fill('#account-old', temp)
  await g.fill('#account-new', 'my own words')
  await shot(g, 'game-renew')
  await g.click('#btn-new-password')
  await g.waitForSelector('#btn-renew')
  checks['the new password works and the old one is dead'] = !!(await post({ action: 'login', name: '바위', password: 'my own words' }, 'z')).token && (await post({ action: 'login', name: '바위', password: temp }, 'z')).error === 'no_match'
}
checks['no errors'] = !errs.length
for (const [id, ok] of Object.entries(checks)) console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}`)
if (errs.length) console.log(errs)
await b.close()
server.close()
process.exit(Object.values(checks).includes(false) ? 1 : 0)
