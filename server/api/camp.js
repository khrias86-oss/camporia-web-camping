import { BlobAccessError, BlobPreconditionFailedError, del, get, head, list, put } from '@vercel/blob'
import { randomBytes } from 'node:crypto'
import { createCampServer } from '../lib/camp.js'

const options = { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60 }

const bare = (tag) => tag.replace(/^W\//, '').replace(/"/g, '').replace(/-(gzip|br|df)$/, '')

const store = {
  async read(path) {
    const found = await get(path, { access: 'private', useCache: false })
    if (!found || found.statusCode !== 200) return null
    return { data: await new Response(found.stream).json(), etag: found.blob.etag }
  },
  async create(path, data) {
    if (await this.read(path)) return false
    try {
      await put(path, JSON.stringify(data), { ...options, allowOverwrite: false })
      return true
    } catch (e) {
      if (e instanceof BlobAccessError) throw e
      // Two sign-ups for one name at the same moment: the second finds the file already there
      if (await this.read(path)) return false
      throw e
    }
  },
  async update(path, data, etag) {
    const write = (tag) => put(path, JSON.stringify(data), { ...options, allowOverwrite: true, ifMatch: tag })
    try {
      await write(etag)
      return true
    } catch (e) {
      if (!(e instanceof BlobPreconditionFailedError)) throw e
    }
    // A compressed download carries a weakened version tag. Ask the store for its own, and write only if it is the same version
    const now = await head(path)
    if (bare(now.etag) !== bare(etag) || now.etag === etag) return false
    try {
      await write(now.etag)
      return true
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) return false
      throw e
    }
  },
  async list(prefix) {
    const all = []
    let cursor
    do {
      const page = await list({ prefix, cursor, limit: 1000 })
      all.push(...page.blobs.map((b) => ({ path: b.pathname, etag: b.etag, size: b.size })))
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
    return all
  },
  async remove(path) {
    await del(path)
  },
}

/** The signing key is made by the server itself on its first day and kept in the private store: nobody ever handles it. */
const KEY_FILE = 'system/signing-key.json'
async function signingKey() {
  const known = await store.read(KEY_FILE)
  if (known) return known.data.key
  const key = randomBytes(48).toString('base64url')
  if (await store.create(KEY_FILE, { key })) return key
  return (await store.read(KEY_FILE)).data.key
}

let starting
const handle = async (request) => {
  starting ??= signingKey().then((secret) =>
    createCampServer({ store, secret, origins: (process.env.CAMP_ORIGINS ?? 'https://khrias86-oss.github.io').split(','), adminPassword: process.env.CAMP_ADMIN_PASSWORD })
  )
  try {
    return (await starting)(request)
  } catch (e) {
    starting = undefined
    console.error('camp server could not start', e instanceof Error ? e.message : 'unknown')
    return new Response('{"error":"server"}', { status: 500, headers: { 'content-type': 'application/json' } })
  }
}

export const POST = handle
export const OPTIONS = handle
export const GET = handle
