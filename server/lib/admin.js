import { createHash, createHmac, randomInt } from 'node:crypto'

/**
 * The keeper's desk: who has an account, and what can be done for them. It never shows what a camper wrote or
 * photographed, only counts. Without a keeper's password of at least 12 characters all of it stays shut.
 */
const ROSTER = 'system/roster.json'
const DESK_HOURS = 12
const LOG_LINES = 60
/** Changed campers read in one request; the page asks again while there are more. */
const READ_AT_ONCE = 40
const isId = (id) => typeof id === 'string' && /^[0-9a-f]{64}$/.test(id)
const pathOf = (id) => `campers/${id}.json`

const list = (v) => (Array.isArray(v) ? v : [])
const dict = (v) => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {})

export function summarise(data) {
  const camp = dict(data.save?.camp)
  const layouts = Object.values(dict(camp.biomeGearMap)).map(list).filter((l) => l.length)
  const notes = list(camp.journal)
  return {
    name: data.name,
    createdAt: data.createdAt ?? null,
    loginAt: data.loginAt ?? null,
    savedAt: data.savedAt ?? null,
    warmth: Number(dict(data.save?.progress).warmth) || 0,
    camps: layouts.length,
    gear: layouts.reduce((n, l) => n + l.length, 0),
    notes: notes.length,
    photos: notes.filter((j) => j?.imageDataUrl).length,
    suspendedAt: data.suspendedAt ?? null,
    temp: data.temp === true,
  }
}

/** Easy to read out over the phone: no 0/O, 1/l/I. */
const makePassword = () => Array.from({ length: 12 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('').replace(/(.{4})(?=.)/g, '$1-')

export function createAdmin({ store, secret, password, now, throttle, same, Refusal, newStamp, newPassword }) {
  const on = typeof password === 'string' && password.length >= 12
  // Part of every pass, so a new password ends all older ones
  const mark = on ? createHmac('sha256', secret).update(`keeper:${password.normalize('NFC')}`).digest('base64url') : ''
  const sign = (body) => createHmac('sha256', secret).update(`desk.${body}`).digest('base64url')
  const digest = (s) => createHash('sha256').update(s).digest('hex')

  const check = (pass) => {
    if (!on) throw new Refusal(503, 'admin_off')
    const [body, mac] = typeof pass === 'string' ? pass.split('.') : []
    if (!body || !mac || !same(sign(body), mac)) throw new Refusal(401, 'signed_out')
    const claim = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (claim.e < now() || claim.m !== mark) throw new Refusal(401, 'signed_out')
  }

  /** Changes a stored file on top of whatever it holds at that moment. `change` returns the new content, or null for "leave it". */
  const amend = async (path, change, empty) => {
    for (let round = 0; round < 4; round++) {
      const found = await store.read(path)
      if (!found && empty === undefined) return null
      const next = change(found ? found.data : empty)
      if (!next) return found?.data ?? empty
      if (found ? await store.update(path, next, found.etag) : await store.create(path, next)) return next
    }
    throw new Refusal(409, 'busy')
  }
  const blank = { campers: {}, log: [] }
  const note = (what, who, edit) =>
    amend(ROSTER, (r) => ({ ...r, campers: edit ? edit({ ...r.campers }) : r.campers, log: [{ at: now(), what, ...(who ? { who } : {}) }, ...list(r.log)].slice(0, LOG_LINES) }), blank)

  /** One change to one camper, then the same change on the roster. */
  const change = async (id, what, edit) => {
    if (!isId(id)) throw new Refusal(400, 'bad_request')
    const data = await amend(pathOf(id), edit)
    if (!data) throw new Refusal(404, 'gone')
    // The mark of the file is unknown here, so the next look reads this camper afresh
    await note(what, data.name, (c) => ({ ...c, [id]: { ...summarise(data), v: '' } }))
    return { camper: { id, ...summarise(data) } }
  }

  const forget = (id) => (r) => {
    if (!r.campers[id]) return null
    const name = r.campers[id].name
    const campers = { ...r.campers }
    delete campers[id]
    return { campers, log: list(r.log).map((l) => (l.who === name ? { ...l, who: undefined } : l)) }
  }

  const actions = {
    async admin_login({ password: given }, ip) {
      if (!on) throw new Refusal(503, 'admin_off')
      throttle(`desk:${ip}`, 6, 9e5)
      if (typeof given !== 'string' || !same(digest(given.normalize('NFC')), digest(password.normalize('NFC')))) throw new Refusal(401, 'no_match')
      const body = Buffer.from(JSON.stringify({ m: mark, e: now() + DESK_HOURS * 36e5 })).toString('base64url')
      return { pass: `${body}.${sign(body)}` }
    },

    /**
     * Everyone, from the roster. Only campers whose file changed since the last look are read again: saves can hold
     * photos, and the free store counts every listing and every byte.
     */
    async admin_list({ pass }) {
      check(pass)
      const files = await store.list('campers/')
      const roster = (await store.read(ROSTER))?.data ?? blank
      const known = roster.campers
      const seen = files.map((f) => ({ ...f, id: f.path.slice('campers/'.length, -'.json'.length) })).filter((f) => isId(f.id))
      const stale = seen.filter((f) => known[f.id]?.v !== f.etag)
      const fresh = {}
      const batch = stale.slice(0, READ_AT_ONCE)
      for (let i = 0; i < batch.length; i += 8) {
        await Promise.all(batch.slice(i, i + 8).map(async (f) => {
          const found = await store.read(f.path)
          if (found) fresh[f.id] = { ...summarise(found.data), v: f.etag }
        }))
      }
      const here = new Set(seen.map((f) => f.id))
      const tidy = (campers) => Object.fromEntries(Object.entries({ ...campers, ...fresh }).filter(([id]) => here.has(id)))
      const changed = batch.length > 0 || Object.keys(known).some((id) => !here.has(id))
      const r = changed ? await amend(ROSTER, (x) => ({ ...x, campers: tidy(x.campers) }), blank) : roster
      const size = new Map(seen.map((f) => [f.id, f.size]))
      return {
        campers: Object.entries(r.campers).filter(([id]) => here.has(id)).map(([id, c]) => ({ ...c, id, v: undefined, bytes: size.get(id) ?? 0 })),
        log: list(r.log),
        waiting: stale.length - batch.length,
      }
    },

    async admin_suspend({ pass, id, on: stop }) {
      check(pass)
      return change(id, stop ? 'suspend' : 'restore', (d) => ({ ...d, suspendedAt: stop ? (d.suspendedAt ?? now()) : null }))
    },

    async admin_sign_out({ pass, id }) {
      check(pass)
      return change(id, 'sign_out', (d) => ({ ...d, stamp: newStamp() }))
    },

    /** A password to pass on by hand. It is shown this once and kept only as a hash; the camper is asked to change it. */
    async admin_reset({ pass, id }) {
      check(pass)
      const fresh = makePassword()
      const kept = await newPassword(fresh)
      return { ...(await change(id, 'reset', (d) => ({ ...d, ...kept, stamp: newStamp(), temp: true }))), password: fresh }
    },

    async admin_remove({ pass, id, name }) {
      check(pass)
      if (!isId(id)) throw new Refusal(400, 'bad_request')
      const found = await store.read(pathOf(id))
      if (!found) throw new Refusal(404, 'gone')
      if (typeof name !== 'string' || name.normalize('NFC').trim() !== found.data.name) throw new Refusal(400, 'name_differs')
      await store.remove(pathOf(id))
      await amend(ROSTER, forget(id))
      await note('remove')
      return { removed: true }
    },
  }

  return {
    actions,
    /** Someone deleted their own account: nothing of them may stay on the roster. */
    forget: (path) => amend(ROSTER, forget(path.slice('campers/'.length, -'.json'.length))),
  }
}
