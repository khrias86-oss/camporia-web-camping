import { create } from 'zustand'
import { isDict } from '../store/saveGuard'

const API = (import.meta.env.VITE_CAMP_API as string | undefined) ?? ''
const KEY = 'camporia_notice_seen'
const AGAIN_MS = 30 * 60_000

interface Notice {
  id: string
  text: string
}

const seen = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** The keeper's one line for everybody. Nothing about the visitor is sent, and without an answer nothing is shown. */
export const useNotice = create<{ notice: Notice | null; putAway: () => void }>((set, get) => ({
  notice: null,
  putAway: () => {
    try {
      localStorage.setItem(KEY, get().notice?.id ?? '')
    } catch {
      // Storage blocked: it stays away until the next visit
    }
    set({ notice: null })
  },
}))

let asked = -Infinity
async function look() {
  if (!API || document.hidden || Date.now() - asked < AGAIN_MS) return
  asked = Date.now()
  try {
    const got: unknown = await (await fetch(API)).json()
    const n = isDict(got) && isDict(got.notice) ? got.notice : null
    useNotice.setState({ notice: n && typeof n.id === 'string' && typeof n.text === 'string' && n.id !== seen() ? { id: n.id, text: n.text } : null })
  } catch {
    // No connection, no notice
  }
}

export function watchNotice(): () => void {
  void look()
  const again = () => void look()
  document.addEventListener('visibilitychange', again)
  return () => document.removeEventListener('visibilitychange', again)
}
