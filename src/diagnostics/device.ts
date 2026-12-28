import type { GraphicsQuality } from '../config/tuning'

export type DeviceClass = 'phone' | 'tablet' | 'desktop'

/** iPads introduce themselves as Macs, so touch support has to break the tie. */
export function getDeviceClass(): DeviceClass {
  if (typeof window === 'undefined') return 'desktop'
  const ua = navigator.userAgent
  const touchMac = /Mac/.test(ua) && navigator.maxTouchPoints > 1
  const handheld = touchMac || /iP(hone|ad|od)|Android/.test(ua) || window.matchMedia?.('(pointer: coarse)').matches
  if (!handheld) return 'desktop'
  return Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight) >= 600 ? 'tablet' : 'phone'
}

const BOOT_KEY = 'camporia_boot'
const STABLE_AFTER_MS = 20_000

/**
 * True when the last visit died shortly after starting. iOS reloads a page it has killed for memory, which would
 * otherwise crash again in a loop; starting light breaks that loop.
 */
export function lastBootCrashed(): boolean {
  try {
    return localStorage.getItem(BOOT_KEY) === 'starting'
  } catch {
    return false
  }
}

/** Marks a start in progress, and clears the mark once the game has proven stable or was left on purpose. */
export function markBoot(): () => void {
  const clear = () => {
    try {
      localStorage.removeItem(BOOT_KEY)
    } catch {
      // Nothing to clear when storage is blocked
    }
  }
  try {
    localStorage.setItem(BOOT_KEY, 'starting')
  } catch {
    return () => {}
  }
  const timer = window.setTimeout(clear, STABLE_AFTER_MS)
  window.addEventListener('pagehide', clear)
  // Putting the page away, or opening the game in a second tab, is not a crash either
  const onHide = () => document.visibilityState === 'hidden' && clear()
  document.addEventListener('visibilitychange', onHide)
  return () => {
    window.clearTimeout(timer)
    window.removeEventListener('pagehide', clear)
    document.removeEventListener('visibilitychange', onHide)
    clear()
  }
}

export function defaultQuality(): GraphicsQuality {
  return getDeviceClass() === 'desktop' ? 'high' : 'standard'
}
