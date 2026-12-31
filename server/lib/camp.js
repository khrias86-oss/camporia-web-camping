import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { createAdmin } from './admin.js'

/**
 * Accounts and saved camps. One private file per camper, named by a hash so the store never lists who plays.
 * Passwords are kept only as salted scrypt hashes; there is no e-mail, and so no way to recover a lost one.
 */
const scryptAsync = promisify(scrypt)
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const TOKEN_DAYS = 90
export const MAX_SAVE_BYTES = 2_000_000

const clean = (name) => (typeof name === 'string' ? name.normalize('NFC').trim() : '')
const validName = (n) => /^[\p{L}\p{N}_.-]{2,16}$/u.test(n)
const validPassword = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 128
const fileFor = (name) => `campers/${createHash('sha256').update(name.toLowerCase()).digest('hex')}.json`
const hashPassword = async (password, salt) => (await scryptAsync(password.normalize('NFC'), Buffer.from(salt, 'hex'), 64, COST)).toString('hex')
const newStamp = () => randomBytes(9).toString('base64url')
const newPassword = async (password) => {
  const salt = randomBytes(16).toString('hex')
  return { salt, hash: await hashPassword(password, salt) }
}
/** The last sign-in is noted at most this often: every note is a write, and the free store counts them. */
const NOTE_LOGIN_MS = 6 * 36e5
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

class Refusal extends Error {
  constructor(status, code, extra) {
    super(code)
    this.status = status
    this.extra = extra
  }
}

/**
 * @param store read(path) → {data, etag} | null · create(path, data) → false if taken · update(path, data, etag) → false if changed meanwhile · remove(path) · list(prefix) → [{path, etag, size}]
 */
export function createCampServer({ store, secret, origins, adminPassword, now = Date.now }) {
  if (!secret || secret.length < 32) throw new Error('The signing key is missing or too short')
  const tries = new Map()

  /** Slows guessing: a few attempts per name and address, then a wait. Each server instance counts for itself. */
  const throttle = (key, limit, windowMs) => {
    const t = now()
    const hits = (tries.get(key) ?? []).filter((x) => t - x < windowMs)
    if (hits.length >= limit) throw new Refusal(429, 'slow_down')
    hits.push(t)
    tries.set(key, hits)
    if (tries.size > 5000) for (const [k, v] of tries) if (t - v[v.length - 1] > windowMs) tries.delete(k)
  }

  const sign = (body) => createHmac('sha256', secret).update(body).digest('base64url')
  const issue = (name, stamp) => {
    const body = Buffer.from(JSON.stringify({ n: name, s: stamp, e: now() + TOKEN_DAYS * 864e5 })).toString('base64url')
    return `${body}.${sign(body)}`
  }
  const open = async (token) => {
    const [body, mac] = typeof token === 'string' ? token.split('.') : []
    if (!body || !mac || !same(sign(body), mac)) throw new Refusal(401, 'signed_out')
    const claim = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (claim.e < now()) throw new Refusal(401, 'signed_out')
    const found = await store.read(fileFor(claim.n))
    // The stamp changes when an account is deleted and made anew, so old tokens die with the old account
    if (!found || found.data.stamp !== claim.s) throw new Refusal(401, 'signed_out')
    if (found.data.suspendedAt) throw new Refusal(403, 'suspended')
    return { path: fileFor(claim.n), ...found }
  }
  const admin = createAdmin({ store, secret, password: adminPassword, now, throttle, same, Refusal, newStamp, newPassword })

  const actions = {
    async signup({ name, password }, ip) {
      const n = clean(name)
      if (!validName(n)) throw new Refusal(400, 'bad_name')
      if (!validPassword(password)) throw new Refusal(400, 'bad_password')
      throttle(`new:${ip}`, 6, 36e5)
      if (!(await admin.signupsOpen())) throw new Refusal(403, 'signups_closed')
      const record = { name: n, ...(await newPassword(password)), stamp: newStamp(), createdAt: now(), loginAt: now(), rev: 0, save: null }
      if (!(await store.create(fileFor(n), record))) throw new Refusal(409, 'name_taken')
      return { name: n, token: issue(n, record.stamp), rev: 0, save: null }
    },
    async login({ name, password }, ip) {
      const n = clean(name)
      throttle(`in:${ip}`, 30, 9e5)
      throttle(`in:${n.toLowerCase()}`, 8, 9e5)
      if (!validName(n) || typeof password !== 'string' || password.length > 128) throw new Refusal(401, 'no_match')
      const found = await store.read(fileFor(n))
      // Work as long for a name that does not exist, so the reply time gives nothing away
      const hash = await hashPassword(password, found?.data.salt ?? '00'.repeat(16))
      if (!found || !same(hash, found.data.hash)) throw new Refusal(401, 'no_match')
      const { data } = found
      if (data.suspendedAt) throw new Refusal(403, 'suspended')
      if (!(now() - data.loginAt < NOTE_LOGIN_MS)) {
        // Nice to know, never worth failing a sign-in for
        await store.update(fileFor(n), { ...data, loginAt: now() }, found.etag).catch(() => false)
      }
      return { name: data.name, token: issue(data.name, data.stamp), rev: data.rev, save: data.save, temp: data.temp === true }
    },
    async pull({ token, rev }) {
      const { data } = await open(token)
      return data.rev === rev ? { name: data.name, rev } : { name: data.name, rev: data.rev, save: data.save }
    },
    async push({ token, rev, save }) {
      if (typeof save !== 'object' || save === null || Array.isArray(save)) throw new Refusal(400, 'bad_save')
      if (JSON.stringify(save).length > MAX_SAVE_BYTES) throw new Refusal(413, 'too_big')
      const { path, data, etag } = await open(token)
      const conflict = (d) => new Refusal(409, 'newer_elsewhere', { rev: d.rev, save: d.save })
      if (data.rev !== rev) throw conflict(data)
      const next = { ...data, rev: rev + 1, save, savedAt: now() }
      if (!(await store.update(path, next, etag))) {
        const late = await store.read(path)
        throw late ? conflict(late.data) : new Refusal(401, 'signed_out')
      }
      return { rev: next.rev }
    },
    async remove({ token, password }, ip) {
      throttle(`del:${ip}`, 8, 9e5)
      const { path, data } = await open(token)
      if (typeof password !== 'string' || password.length > 128 || !same(await hashPassword(password, data.salt), data.hash)) throw new Refusal(403, 'no_match')
      await store.remove(path)
      // The account is gone either way; a leftover line on the roster goes at the keeper's next look
      await admin.forget(path).catch((e) => console.error('roster not updated', e instanceof Error ? e.message : 'unknown'))
      return { removed: true }
    },
    /** A new password signs every other device out. */
    async repass({ token, password, next }, ip) {
      throttle(`re:${ip}`, 8, 9e5)
      const { path, data, etag } = await open(token)
      if (typeof password !== 'string' || password.length > 128 || !same(await hashPassword(password, data.salt), data.hash)) throw new Refusal(403, 'no_match')
      if (!validPassword(next)) throw new Refusal(400, 'bad_password')
      const stamp = newStamp()
      if (!(await store.update(path, { ...data, ...(await newPassword(next)), stamp, temp: false }, etag))) throw new Refusal(409, 'busy')
      return { token: issue(data.name, stamp) }
    },
    ...admin.actions,
  }

  return async function handle(request) {
    const origin = request.headers.get('origin') ?? ''
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'origin' }
    if (origins.includes(origin)) headers['access-control-allow-origin'] = origin
    const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers })
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } })
    }
    if (request.method === 'GET') {
      // The same for everyone, so any page may read it and the cache in front answers nearly all of it
      const open = { ...headers, 'access-control-allow-origin': '*' }
      delete open.vary
      try {
        return new Response(JSON.stringify({ notice: await admin.notice() }), { status: 200, headers: { ...open, 'cache-control': 'public, max-age=0, s-maxage=300' } })
      } catch (e) {
        console.error('notice not read', e instanceof Error ? e.message : 'unknown')
        return new Response('{"notice":null}', { status: 200, headers: { ...open, 'cache-control': 'public, max-age=0, s-maxage=60' } })
      }
    }
    if (request.method !== 'POST') return reply(405, { error: 'post_only' })
    if (!origins.includes(origin)) return reply(403, { error: 'wrong_site' })
    try {
      const text = await request.text()
      if (text.length > MAX_SAVE_BYTES + 4096) throw new Refusal(413, 'too_big')
      let body
      try {
        body = JSON.parse(text)
      } catch {
        throw new Refusal(400, 'bad_request')
      }
      const action = Object.hasOwn(actions, body?.action) ? actions[body.action] : null
      if (!action) throw new Refusal(400, 'bad_request')
      const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
      return reply(200, await action(body, ip))
    } catch (e) {
      if (e instanceof Refusal) return reply(e.status, { error: e.message, ...e.extra })
      console.error('camp server error', e instanceof Error ? e.message : 'unknown')
      return reply(500, { error: 'server' })
    }
  }
}
