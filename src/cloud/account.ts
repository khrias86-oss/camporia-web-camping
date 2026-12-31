import { create } from 'zustand'
import { adoptSavedCamp, CAMP_KEY, useGameStore } from '../store/gameStore'
import { adoptSavedProgress, EARNED, PROGRESS_KEY, useProgressStore } from '../store/progressStore'
import { isDict, keepBackup, parseSave } from '../store/saveGuard'
import { DEVICE_ONLY, forCloud, mergeSaves, type CloudSave, type Dict } from './mergeSaves'

/** Empty when this build has no save server: then nothing about accounts is shown at all. */
const API = (import.meta.env.VITE_CAMP_API as string | undefined) ?? ''
const KEY = 'camporia_account_v1'
/**
 * Changes settle before they are sent, and uploads keep their distance: the free store allows 2,000 writes a month and
 * locks for 30 days beyond that. Leaving the page still saves at once.
 */
const SETTLE_MS = 45_000
const BETWEEN_PUSHES_MS = 300_000
const PULL_AFTER_MS = 60_000
const PHOTO_BUDGET = 1_500_000

const MESSAGES: Record<string, string> = {
  bad_name: '별명은 한글·영문·숫자 2~16자로 지어 주세요.',
  bad_password: '비밀번호는 8자 이상으로 정해 주세요.',
  name_taken: '이미 쓰고 있는 별명이에요. 다른 별명을 지어 주세요.',
  no_match: '별명이나 비밀번호가 맞지 않아요.',
  slow_down: '시도가 너무 많았어요. 잠시 쉬었다가 다시 해 주세요.',
  suspended: '이 계정은 지금 이용이 멈춰 있어요. 이 기기의 캠프는 그대로예요.',
  signups_closed: '지금은 새 가입을 잠시 쉬고 있어요. 가입하지 않아도 캠핑은 그대로 즐길 수 있어요.',
  busy: '저장하는 중이었어요. 잠시 뒤 다시 해 주세요.',
  signed_out: '로그인이 끝났어요. 다시 로그인해 주세요.',
  too_big: '저장할 내용이 너무 커요. 일지의 사진을 조금 정리해 주세요.',
  offline: '저장 서버에 닿지 못했어요. 이 기기에는 그대로 저장돼 있어요.',
}
const say = (code: string) => MESSAGES[code] ?? '저장 서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.'

interface Remembered {
  name: string
  token: string
  /** The server revision this device last agreed with. */
  rev: number
  /** Changed since then? */
  dirty: boolean
  savedAt: number
}

interface AccountState {
  enabled: boolean
  name: string | null
  busy: boolean
  syncing: boolean
  lastSync: number | null
  error: string | null
  signUp: (name: string, password: string) => Promise<boolean>
  logIn: (name: string, password: string) => Promise<boolean>
  logOut: () => Promise<void>
  removeAccount: (password: string) => Promise<boolean>
  /** True after signing in with a password the keeper handed out. */
  temporary: boolean
  changePassword: (password: string, next: string) => Promise<boolean>
  syncNow: () => Promise<void>
  clearError: () => void
}

class Refused extends Error {
  readonly body: Dict
  constructor(code: string, body: Dict = {}) {
    super(code)
    this.body = body
  }
}

async function call(action: string, body: Dict, keepalive = false): Promise<Dict> {
  let res: Response
  try {
    res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...body }), keepalive })
  } catch {
    throw new Refused('offline')
  }
  const data: unknown = await res.json().catch(() => ({}))
  const dict = isDict(data) ? data : {}
  if (!res.ok) throw new Refused(typeof dict.error === 'string' ? dict.error : 'server', dict)
  return dict
}

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage blocked or full: this visit goes on from memory
  }
}

function recall(): Remembered | null {
  const d = parseSave(read(KEY))
  if (typeof d.name !== 'string' || typeof d.token !== 'string') return null
  return { name: d.name, token: d.token, rev: Number(d.rev) || 0, dirty: d.dirty === true, savedAt: Number(d.savedAt) || 0 }
}

let me: Remembered | null = API ? recall() : null
let timer = 0
let lastPull = 0
let lastPush = 0
let applying = false
let running: Promise<void> | null = null

const remember = (next: Remembered | null) => {
  me = next
  write(KEY, next ? JSON.stringify(next) : null)
}

/** What this device has now, light enough to send: the oldest photos stay home first. */
function localSave(): CloudSave {
  const camp = forCloud(parseSave(read(CAMP_KEY)))
  const journal = Array.isArray(camp.journal) ? [...(camp.journal as Dict[])] : []
  for (let i = journal.length - 1; i >= 0 && JSON.stringify(journal).length > PHOTO_BUDGET; i--) journal[i] = { ...journal[i], imageDataUrl: undefined }
  return { camp: { ...camp, journal }, progress: parseSave(read(PROGRESS_KEY)), savedAt: me?.savedAt || Date.now() }
}

const asSave = (v: unknown): CloudSave | null =>
  isDict(v) && isDict(v.camp) && isDict(v.progress) ? { camp: v.camp, progress: v.progress, savedAt: Number(v.savedAt) || 0 } : null

/** Puts a save from elsewhere on this device. It passes the same checks as any save read from storage. */
function adopt(save: CloudSave, fresh = false): void {
  applying = true
  try {
    const here = parseSave(read(CAMP_KEY))
    // What stood here before, without its photos: they would not fit twice
    keepBackup(CAMP_KEY, JSON.stringify(here, (k, v: unknown) => (k === 'imageDataUrl' ? undefined : v)))
    const device = Object.fromEntries(DEVICE_ONLY.filter((k) => k in here).map((k) => [k, here[k]]))
    write(CAMP_KEY, JSON.stringify({ ...(fresh ? {} : here), ...save.camp, ...device }))
    write(PROGRESS_KEY, JSON.stringify(save.progress))
    adoptSavedCamp()
    adoptSavedProgress()
  } finally {
    applying = false
  }
}

const hasPlayed = (s: CloudSave) =>
  (isDict(s.camp.biomeGearMap) && Object.values(s.camp.biomeGearMap).some((l) => Array.isArray(l) && l.length > 0)) || Number(s.progress.warmth) > 0

export const useAccountStore = create<AccountState>((set, get) => {
  const fail = (e: unknown) => {
    const code = e instanceof Refused ? e.message : 'server'
    if (code === 'signed_out') {
      remember(null)
      set({ name: null })
    }
    set({ error: say(code) })
  }

  const push = async (keepalive = false): Promise<void> => {
    for (let round = 0; round < 3 && me?.dirty; round++) {
      const mine = localSave()
      const sentAt = me.savedAt
      lastPush = Date.now()
      try {
        const r = await call('push', { token: me.token, rev: me.rev, save: mine as unknown as Dict }, keepalive)
        // Anything changed while it was on its way still has to go
        if (me) remember({ ...me, rev: Number(r.rev), dirty: me.savedAt !== sentAt })
        return
      } catch (e) {
        const theirs = e instanceof Refused && e.message === 'newer_elsewhere' ? asSave(e.body.save) : null
        if (!theirs || !me) throw e
        adopt(mergeSaves(theirs, localSave()))
        remember({ ...me, rev: Number((e as Refused).body.rev), dirty: true, savedAt: Date.now() })
      }
    }
  }

  const pull = async (): Promise<void> => {
    if (!me) return
    lastPull = Date.now()
    const r = await call('pull', { token: me.token, rev: me.rev })
    const theirs = asSave(r.save)
    if (!me || !theirs) return
    if (me.dirty) {
      adopt(mergeSaves(theirs, localSave()))
      remember({ ...me, rev: Number(r.rev), savedAt: Date.now() })
    } else {
      adopt(theirs)
      remember({ ...me, rev: Number(r.rev), savedAt: theirs.savedAt })
    }
  }

  /** One sync at a time, in order. */
  const sync = (work: () => Promise<void>): Promise<void> => {
    const next = (running ?? Promise.resolve()).then(async () => {
      if (!me) return
      set({ syncing: true })
      try {
        await work()
        set({ lastSync: Date.now(), error: null })
      } catch (e) {
        fail(e)
      } finally {
        set({ syncing: false })
      }
    })
    running = next
    return next
  }

  const enter = async (action: 'signup' | 'login', name: string, password: string): Promise<boolean> => {
    set({ busy: true, error: null })
    try {
      const r = await call(action, { name, password })
      const theirs = asSave(r.save)
      const mine = localSave()
      remember({ name: String(r.name), token: String(r.token), rev: Number(r.rev) || 0, dirty: false, savedAt: theirs?.savedAt ?? Date.now() })
      if (theirs) {
        // Camps already pitched here as a guest come along
        adopt(hasPlayed(mine) ? mergeSaves(theirs, { ...mine, camp: { ...mine.camp, gearAt: {} }, savedAt: Math.min(mine.savedAt, theirs.savedAt - 1) }) : theirs)
      }
      if (me && (!theirs || hasPlayed(mine))) remember({ ...me, dirty: true })
      set({ name: String(r.name), temporary: r.temp === true })
      await sync(push)
      useGameStore.getState().showToast(action === 'signup' ? `🏕️ ${String(r.name)}님, 환영해요! 이제 어느 기기에서나 이어져요` : `🏕️ ${String(r.name)}님의 캠프를 불러왔어요`)
      return true
    } catch (e) {
      set({ error: say(e instanceof Refused ? e.message : 'server') })
      return false
    } finally {
      set({ busy: false })
    }
  }

  if (API && typeof window !== 'undefined') {
    const touched = () => {
      if (!me || applying) return
      remember({ ...me, dirty: true, savedAt: Date.now() })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void sync(push), Math.max(SETTLE_MS, lastPush + BETWEEN_PUSHES_MS - Date.now()))
    }
    // Only what is saved counts as a change; the clock ticking or the camper walking does not
    const watched = ['biomeGearMap', 'journal', 'discoveredConstellations', 'biomeBestScores', 'animalBonds', 'animalGiftsClaimed', 'cozyMoments', 'worldRewards', 'cairnTiers', 'snowmanStyle', 'outfit'] as const
    useGameStore.subscribe((s, p) => {
      if (watched.some((k) => s[k] !== p[k])) touched()
    })
    useProgressStore.subscribe((s, p) => {
      if (EARNED.some((k) => s[k] !== p[k])) touched()
    })
    document.addEventListener('visibilitychange', () => {
      if (!me) return
      if (document.visibilityState === 'hidden') {
        if (!me.dirty) return
        window.clearTimeout(timer)
        // Browsers only finish small requests after a page is gone; a larger save waits for the next visit
        void sync(() => push(JSON.stringify(localSave()).length < 60_000))
      } else if (Date.now() - lastPull > PULL_AFTER_MS) void sync(async () => {
        await pull()
        await push()
      })
    })
    if (me) queueMicrotask(() => void get().syncNow())
  }

  return {
    enabled: API !== '',
    name: me?.name ?? null,
    busy: false,
    syncing: false,
    lastSync: null,
    error: null,
    temporary: false,
    signUp: (name, password) => enter('signup', name, password),
    logIn: (name, password) => enter('login', name, password),
    logOut: async () => {
      window.clearTimeout(timer)
      await sync(push)
      // Unsent changes would be lost to the account, so say so instead of signing out quietly
      if (me?.dirty) return
      remember(null)
      set({ name: null, lastSync: null, error: null })
      // The camp is safe on the server. Leaving it here would mix it into whoever logs in next on this device
      adopt({ camp: {}, progress: {}, savedAt: 0 }, true)
    },
    removeAccount: async (password) => {
      if (!me) return false
      set({ busy: true, error: null })
      try {
        await call('remove', { token: me.token, password })
        window.clearTimeout(timer)
        remember(null)
        set({ name: null, lastSync: null })
        return true
      } catch (e) {
        fail(e)
        return false
      } finally {
        set({ busy: false })
      }
    },
    changePassword: async (password, next) => {
      if (!me) return false
      set({ busy: true, error: null })
      try {
        // After any upload on its way, so the new token is not used with the old one still out
        await running
        const r = await call('repass', { token: me.token, password, next })
        if (me) remember({ ...me, token: String(r.token) })
        set({ temporary: false })
        useGameStore.getState().showToast('🔑 비밀번호를 바꿨어요. 다른 기기에서는 다시 로그인해 주세요')
        return true
      } catch (e) {
        fail(e)
        return false
      } finally {
        set({ busy: false })
      }
    },
    syncNow: () =>
      sync(async () => {
        await pull()
        await push()
      }),
    clearError: () => set({ error: null }),
  }
})
