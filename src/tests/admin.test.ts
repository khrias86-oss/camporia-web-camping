import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript, shared with the server
import { createCampServer } from '../../server/lib/camp.js'
import { byRecency, countBy, lastSeen, pick, signupsByDay, tally, toCsv, type Camper } from '../admin/desk'

const SITE = 'https://khrias86-oss.github.io'
const KEEPER = 'a keeper password'
type Reply = Record<string, unknown> & { status: number }

function setup(adminPassword: string | undefined = KEEPER) {
  const files = new Map<string, { data: Record<string, unknown>; etag: string }>()
  const clock = { t: Date.UTC(2027, 0, 1) }
  const reads: string[] = []
  let n = 0
  const store = {
    read: async (p: string) => (reads.push(p), structuredClone(files.get(p) ?? null)),
    create: async (p: string, data: Record<string, unknown>) => !files.has(p) && !!files.set(p, { data, etag: `${++n}` }),
    update: async (p: string, data: Record<string, unknown>, etag: string) => files.get(p)?.etag === etag && !!files.set(p, { data, etag: `${++n}` }),
    remove: async (p: string) => void files.delete(p),
    list: async (prefix: string) => [...files].filter(([p]) => p.startsWith(prefix)).map(([path, f]) => ({ path, etag: f.etag, size: JSON.stringify(f.data).length })),
  }
  const handle = createCampServer({ store, secret: 'x'.repeat(40), origins: [SITE], adminPassword, now: () => clock.t })
  const post = async (body: object, ip = '1.1.1.1'): Promise<Reply> => {
    const res: Response = await handle(new Request('https://s/api/camp', { method: 'POST', headers: { origin: SITE, 'x-forwarded-for': ip }, body: JSON.stringify(body) }))
    return { status: res.status, ...((await res.json()) as Record<string, unknown>) }
  }
  const get = async () => (await (await handle(new Request('https://s/api/camp', { headers: { origin: 'https://anyone.example' } }))).json()) as { notice: { id: string; text: string } | null }
  const enter = async () => String((await post({ action: 'admin_login', password: KEEPER })).pass)
  const look = async (pass: string) => (await post({ action: 'admin_list', pass })) as Reply & { campers: Camper[]; log: Array<{ what: string; who?: string }>; waiting: number }
  return { post, get, files, clock, reads, enter, look }
}
const who = { name: '바위', password: 'long enough' }

describe('the keeper', () => {
  it('stays shut without a password of its own, or with a short one', async () => {
    for (const p of ['', 'short']) {
      const { post } = setup(p)
      expect((await post({ action: 'admin_login', password: p })).status).toBe(503)
      expect((await post({ action: 'admin_list', pass: 'a.b' })).status).toBe(503)
    }
  })

  it('lets no camper in, whatever pass they show', async () => {
    const { post, enter, clock } = setup()
    const { token } = await post({ action: 'signup', ...who })
    const actions = ['admin_list', 'admin_suspend', 'admin_sign_out', 'admin_reset', 'admin_remove', 'admin_memo', 'admin_notice', 'admin_signups']
    for (const action of actions) for (const pass of [token, undefined, 'x.y', '']) expect((await post({ action, pass, id: 'a'.repeat(64) })).status).toBe(401)
    const pass = await enter()
    // Nor does the keeper's pass open a camp
    expect((await post({ action: 'pull', token: pass })).status).toBe(401)
    clock.t += 13 * 36e5
    expect((await post({ action: 'admin_list', pass })).status).toBe(401)
    for (let i = 0; i < 6; i++) await post({ action: 'admin_login', password: 'wrong wrong wrong' }, '9.9.9.9')
    expect((await post({ action: 'admin_login', password: KEEPER }, '9.9.9.9')).status).toBe(429)
  })

  it('sees who plays, and never what they wrote', async () => {
    const { post, enter, look } = setup()
    const { token } = await post({ action: 'signup', ...who })
    await post({ action: 'push', token, rev: 0, save: { camp: { biomeGearMap: { mountain: [1, 2], beach: [] }, journal: [{ note: '비밀 일기', imageDataUrl: 'data:x' }, { note: 'b' }] }, progress: { warmth: 120 } } })
    const r = await look(await enter())
    expect(r.campers).toMatchObject([{ name: '바위', places: ['mountain'], gear: 2, notes: 2, photos: 1, warmth: 120, suspendedAt: null }])
    expect(JSON.stringify(r)).not.toMatch(/비밀 일기|data:x|hash|salt|stamp/)
  })

  it('reads a camper again only when something changed', async () => {
    const { post, enter, look, reads } = setup()
    const a = await post({ action: 'signup', ...who })
    await post({ action: 'signup', ...who, name: '토리' })
    const pass = await enter()
    await look(pass)
    reads.length = 0
    expect((await look(pass)).campers).toHaveLength(2)
    expect(reads).toEqual(['system/roster.json', 'system/settings.json'])
    await post({ action: 'push', token: a.token, rev: 0, save: {} })
    reads.length = 0
    await look(pass)
    expect(reads.filter((p) => p.startsWith('campers/'))).toHaveLength(1)
  })

  it('stops a camper and lets them back with everything in place', async () => {
    const { post, enter, look } = setup()
    const { token } = await post({ action: 'signup', ...who })
    await post({ action: 'push', token, rev: 0, save: { camp: { cairnTiers: 5 } } })
    const pass = await enter()
    const [{ id }] = (await look(pass)).campers
    await post({ action: 'admin_suspend', pass, id, on: true })
    for (const body of [{ action: 'login', ...who }, { action: 'pull', token }, { action: 'push', token, rev: 1, save: {} }]) expect(await post(body)).toMatchObject({ status: 403, error: 'suspended' })
    // Only the right password learns that the account is stopped
    expect((await post({ action: 'login', name: who.name, password: 'wrong wrong' })).error).toBe('no_match')
    await post({ action: 'admin_suspend', pass, id, on: false })
    expect(await post({ action: 'login', ...who })).toMatchObject({ status: 200, save: { camp: { cairnTiers: 5 } } })
    expect((await look(pass)).log.map((l) => l.what)).toEqual(['restore', 'suspend'])
  })

  it('hands out a password that the camper then makes their own', async () => {
    const { post, enter, look, files } = setup()
    const { token } = await post({ action: 'signup', ...who })
    const pass = await enter()
    const [{ id }] = (await look(pass)).campers
    const { password } = await post({ action: 'admin_reset', pass, id })
    expect(password).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
    expect(JSON.stringify([...files])).not.toContain(password)
    expect((await post({ action: 'pull', token })).status).toBe(401)
    expect((await post({ action: 'login', ...who })).status).toBe(401)
    const back = await post({ action: 'login', name: who.name, password })
    expect(back.temp).toBe(true)
    const changed = await post({ action: 'repass', token: back.token, password, next: 'my own words' })
    expect((await post({ action: 'pull', token: back.token })).status).toBe(401)
    expect((await post({ action: 'pull', token: changed.token })).status).toBe(200)
    expect((await post({ action: 'login', name: who.name, password: 'my own words' })).temp).toBe(false)
    expect((await look(pass)).campers[0].temp).toBe(false)
  })

  it('deletes only on the exact name, and keeps no name behind', async () => {
    const { post, enter, look, files } = setup()
    await post({ action: 'signup', ...who })
    const own = await post({ action: 'signup', ...who, name: '토리' })
    const pass = await enter()
    const id = (await look(pass)).campers.find((c) => c.name === '바위')!.id
    await post({ action: 'admin_sign_out', pass, id })
    expect((await post({ action: 'admin_remove', pass, id, name: '바우' })).status).toBe(400)
    expect((await post({ action: 'admin_remove', pass, id, name: '바위' })).status).toBe(200)
    // One who leaves by themselves is gone from the roster at once, not at the next look
    await post({ action: 'remove', token: own.token, password: who.password })
    expect(JSON.stringify([...files])).not.toMatch(/바위|토리/)
    expect((await look(pass)).campers).toEqual([])
  })

  it('notes a sign-in, but not every one', async () => {
    const { post, files, clock } = setup()
    await post({ action: 'signup', ...who })
    const at = () => [...files.values()][0].data.loginAt
    const first = at()
    clock.t += 36e5
    await post({ action: 'login', ...who })
    expect(at()).toBe(first)
    clock.t += 6 * 36e5
    await post({ action: 'login', ...who })
    expect(at()).toBe(clock.t)
  })

  it('puts a line up for everyone, for as long as asked', async () => {
    const { post, get, enter, clock, reads } = setup()
    expect(await get()).toEqual({ notice: null })
    const pass = await enter()
    expect((await post({ action: 'admin_notice', pass, text: 'x'.repeat(121), days: 1 })).status).toBe(400)
    await post({ action: 'admin_notice', pass, text: ' 오늘 밤\n점검 ', days: 1 })
    expect((await get()).notice?.text).toBe('오늘 밤 점검')
    reads.length = 0
    for (let i = 0; i < 50; i++) await get()
    expect(reads).toHaveLength(0)
    clock.t += 25 * 36e5
    expect(await get()).toEqual({ notice: null })
    const again = await enter()
    await post({ action: 'admin_notice', pass: again, text: '계속', days: 0 })
    clock.t += 9 * 36e5
    expect((await get()).notice?.text).toBe('계속')
    await post({ action: 'admin_notice', pass: again, text: '', days: 0 })
    expect(await get()).toEqual({ notice: null })
  })

  it('closes the gate to newcomers only, and keeps the notice as it was', async () => {
    const { post, get, enter, look } = setup()
    await post({ action: 'signup', ...who })
    const pass = await enter()
    await post({ action: 'admin_notice', pass, text: '소식', days: 7 })
    await post({ action: 'admin_signups', pass, on: false })
    expect(await post({ action: 'signup', ...who, name: '토리' })).toMatchObject({ status: 403, error: 'signups_closed' })
    expect((await post({ action: 'login', ...who })).status).toBe(200)
    expect((await get()).notice?.text).toBe('소식')
    expect(await look(pass)).toMatchObject({ settings: { signups: false, notice: { text: '소식' } } })
    await post({ action: 'admin_signups', pass, on: true })
    expect((await post({ action: 'signup', ...who, name: '토리' })).status).toBe(200)
  })

  it('keeps a memo through every change, out of the camper’s sight, until the camper goes', async () => {
    const { post, enter, look, files } = setup()
    const { token } = await post({ action: 'signup', ...who })
    const pass = await enter()
    const [{ id }] = (await look(pass)).campers
    await post({ action: 'admin_memo', pass, id, text: '본인 확인함' })
    await post({ action: 'push', token, rev: 0, save: {} })
    expect((await look(pass)).campers[0].memo).toBe('본인 확인함')
    await post({ action: 'admin_sign_out', pass, id })
    expect((await look(pass)).campers[0].memo).toBe('본인 확인함')
    expect(JSON.stringify(await post({ action: 'login', ...who }))).not.toContain('본인 확인함')
    await post({ action: 'admin_remove', pass, id, name: who.name })
    expect(JSON.stringify([...files])).not.toContain('본인 확인함')
  })

  it('reads many campers in turns until all are in', async () => {
    const { post, enter, look } = setup()
    for (let i = 0; i < 45; i++) await post({ action: 'signup', ...who, name: `c${i}` }, `2.2.2.${i}`)
    const pass = await enter()
    expect(await look(pass)).toMatchObject({ waiting: 5 })
    const r = await look(pass)
    expect([r.campers.length, r.waiting]).toEqual([45, 0])
  }, 30_000)
})

describe('the desk', () => {
  const now = Date.UTC(2027, 0, 31)
  const c = (name: string, days: number, more: Partial<Camper> = {}): Camper => ({ id: name, name, bytes: 10, createdAt: now - 60 * 864e5, loginAt: null, savedAt: now - days * 864e5, warmth: 0, places: [], gear: 0, notes: 0, photos: 0, suspendedAt: null, temp: false, ...more })
  const all = [c('Tori', 1), c('바위', 40, { suspendedAt: 1 }), c('하나', 3)]
  it('finds, filters and counts', () => {
    expect(pick(all, 'tor', 'all', 'seen', now).map((x) => x.name)).toEqual(['Tori'])
    expect(pick(all, '', 'week', 'seen', now).map((x) => x.name)).toEqual(['Tori', '하나'])
    expect(pick(all, '', 'quiet', 'seen', now).map((x) => x.name)).toEqual(['바위'])
    expect(tally(all, now)).toMatchObject({ all: 3, active: 2, fresh: 0, suspended: 1, bytes: 30 })
    expect(byRecency(all, now).map((b) => b.n)).toEqual([0, 2, 0, 1])
    expect(countBy(['a', 'b', 'b'])).toEqual([{ label: 'b', n: 2 }, { label: 'a', n: 1 }])
    const days = signupsByDay([c('n', 1, { createdAt: now }), c('o', 1, { createdAt: now - 13 * 864e5 }), c('p', 1, { createdAt: now - 14 * 864e5 })], now)
    expect([days.length, days[0].n, days[13].n]).toEqual([14, 1, 1])
    const csv = toCsv([c('-1+1', 1, { memo: '=HYPERLINK("x")' })], () => 3)
    expect(csv).toContain(`"'-1+1"`)
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(lastSeen(c('x', 5, { loginAt: now }))).toBe(now)
  })
})
