import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript, shared with the server
import { createCampServer } from '../../server/lib/camp.js'
import { mergeSaves } from '../cloud/mergeSaves'

const SITE = 'https://khrias86-oss.github.io'

function setup() {
  const files = new Map<string, { data: unknown; etag: string }>()
  let n = 0
  const store = {
    read: async (p: string) => structuredClone(files.get(p) ?? null),
    create: async (p: string, data: unknown) => !files.has(p) && !!files.set(p, { data, etag: `${++n}` }),
    update: async (p: string, data: unknown, etag: string) => files.get(p)?.etag === etag && !!files.set(p, { data, etag: `${++n}` }),
    remove: async (p: string) => void files.delete(p),
  }
  const handle = createCampServer({ store, secret: 'x'.repeat(40), origins: [SITE] })
  const post = async (body: object, origin = SITE): Promise<Record<string, unknown>> => {
    const res: Response = await handle(new Request('https://s/api/camp', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }))
    return { status: res.status, ...((await res.json()) as Record<string, unknown>) }
  }
  return { post, files }
}
const who = { name: '바위', password: 'long enough' }

describe('save server', () => {
  it('carries a camp from one device to another', async () => {
    const { post, files } = setup()
    const a = await post({ action: 'signup', ...who })
    expect(a.status).toBe(200)
    expect(JSON.stringify([...files])).not.toContain(who.password)
    expect(await post({ action: 'push', token: a.token, rev: 0, save: { camp: { cairnTiers: 5 } } })).toMatchObject({ status: 200, rev: 1 })
    const b = await post({ action: 'login', ...who })
    expect(b).toMatchObject({ rev: 1, save: { camp: { cairnTiers: 5 } } })
  })

  it('never lets a stale device overwrite a newer save', async () => {
    const { post } = setup()
    const { token } = await post({ action: 'signup', ...who })
    await post({ action: 'push', token, rev: 0, save: { v: 'new' } })
    expect(await post({ action: 'push', token, rev: 0, save: { v: 'old' } })).toMatchObject({ status: 409, rev: 1, save: { v: 'new' } })
  })

  it('refuses taken names, wrong passwords, forged tokens, other sites and endless guessing', async () => {
    const { post } = setup()
    const { token } = await post({ action: 'signup', ...who })
    expect((await post({ action: 'signup', ...who })).status).toBe(409)
    expect((await post({ action: 'login', name: who.name, password: 'wrong wrong' })).status).toBe(401)
    expect((await post({ action: 'pull', token: `${String(token).slice(0, -3)}abc` })).status).toBe(401)
    expect((await post({ action: 'login', ...who }, 'https://elsewhere.example')).status).toBe(403)
    expect((await post({ action: 'constructor' })).status).toBe(400)
    for (let i = 0; i < 8; i++) await post({ action: 'login', name: who.name, password: 'wrong wrong' })
    expect((await post({ action: 'login', ...who })).status).toBe(429)
  })

  it('deletes everything about a camper who leaves', async () => {
    const { post, files } = setup()
    const { token } = await post({ action: 'signup', ...who })
    expect((await post({ action: 'remove', token, password: 'wrong wrong' })).status).toBe(403)
    expect((await post({ action: 'remove', token, password: who.password })).status).toBe(200)
    expect(files.size).toBe(0)
    expect((await post({ action: 'pull', token })).status).toBe(401)
  })
})

describe('mergeSaves', () => {
  it('keeps everything earned on both devices and the later layout', () => {
    const phone = { savedAt: 1, camp: { animalBonds: { mountain: 40 }, cozyMoments: ['a'], biomeGearMap: { mountain: [1], beach: [2] }, outfit: 'old' }, progress: { warmth: 300, booksRead: ['x'] } }
    const pad = { savedAt: 2, camp: { animalBonds: { mountain: 10, beach: 5 }, cozyMoments: ['b'], biomeGearMap: { mountain: [3] }, outfit: 'new' }, progress: { warmth: 120, booksRead: ['y'] } }
    for (const m of [mergeSaves(phone, pad), mergeSaves(pad, phone)]) {
      expect(m.camp).toMatchObject({ animalBonds: { mountain: 40, beach: 5 }, cozyMoments: ['a', 'b'], biomeGearMap: { mountain: [3], beach: [2] }, outfit: 'new' })
      expect(m.progress).toMatchObject({ warmth: 300, booksRead: ['x', 'y'] })
    }
  })

  const note = (who: string, day: number, month = 12) => ({ id: `j_${Date.UTC(2026, month - 1, day)}_${who}${day}`, createdAt: new Date(Date.UTC(2026, month - 1, day)).toLocaleString('ko-KR'), note: who })
  const save = (savedAt: number, camp: Record<string, unknown>) => ({ savedAt, camp, progress: {} })

  it('keeps the newest journal pages whichever device wrote them', () => {
    const recent = Array.from({ length: 20 }, (_, i) => note('phone', 28 - i))
    const older = Array.from({ length: 20 }, (_, i) => note('pad', 28 - i, 11))
    for (const m of [mergeSaves(save(1, { journal: recent }), save(2, { journal: older })), mergeSaves(save(2, { journal: older }), save(1, { journal: recent }))]) {
      const ids = (m.camp.journal as Array<{ id: string }>).map((e) => e.id)
      expect(ids).toEqual([...recent, ...older.slice(0, 4)].map((e) => e.id))
    }
  })

  it('leaves a deleted page deleted', () => {
    const [a, b] = [note('x', 3), note('x', 2)]
    const m = mergeSaves(save(1, { journal: [a, b] }), save(2, { journal: [b], journalGone: [a.id] }))
    expect(m.camp.journal).toEqual([b])
    expect(m.camp.journalGone).toEqual([a.id])
  })

  it('takes each camp from the device that changed it last, packed-away camps included', () => {
    const phone = save(9, { biomeGearMap: { mountain: [1], beach: [2] }, gearAt: { mountain: 5, beach: 5 } })
    const pad = save(3, { biomeGearMap: { mountain: [], beach: [4] }, gearAt: { mountain: 6, beach: 4 } })
    for (const m of [mergeSaves(phone, pad), mergeSaves(pad, phone)]) {
      expect(m.camp).toMatchObject({ biomeGearMap: { mountain: [], beach: [2] }, gearAt: { mountain: 6, beach: 5 } })
    }
  })

  it('still protects camps saved before changes were timed', () => {
    expect(mergeSaves(save(1, { biomeGearMap: { mountain: [1] } }), save(2, { biomeGearMap: { mountain: [] }, gearAt: { mountain: 9 } })).camp.biomeGearMap).toEqual({ mountain: [1] })
  })
})
