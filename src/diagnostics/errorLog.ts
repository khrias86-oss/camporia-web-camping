/**
 * On-device error log. A static game has no server to hear about crashes, so each device keeps a short,
 * de-duplicated record that the player can choose to copy and send. Nothing leaves the device by itself.
 */
export interface LoggedError {
  source: string
  message: string
  stack: string
  count: number
  first: string
  last: string
}

const KEY = 'camporia_error_log'
const MAX_ENTRIES = 24

let entries: LoggedError[] | null = null
let saveTimer = 0
const facts: Record<string, string | number | boolean> = {}

function load(): LoggedError[] {
  if (entries) return entries
  entries = []
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (Array.isArray(raw)) {
      entries = raw
        .filter((e): e is LoggedError => !!e && typeof e.message === 'string' && typeof e.count === 'number')
        .slice(0, MAX_ENTRIES)
    }
  } catch {
    // Unreadable log: start a fresh one
  }
  return entries
}

function save(): void {
  saveTimer = 0
  try {
    localStorage.setItem(KEY, JSON.stringify(load()))
  } catch {
    // Storage full or blocked: the log still lives for this visit
  }
}

/** Notes a failure once, however many frames it repeats for. */
export function recordError(source: string, error: unknown): void {
  const err = error instanceof Error ? error : new Error(String(error))
  const list = load()
  const now = new Date().toISOString()
  const known = list.find((e) => e.source === source && e.message === err.message)
  if (known) {
    known.count++
    known.last = now
  } else {
    list.unshift({
      source,
      message: err.message.slice(0, 300),
      stack: (err.stack ?? '').split('\n').slice(0, 6).join('\n').slice(0, 900),
      count: 1,
      first: now,
      last: now,
    })
    list.length = Math.min(list.length, MAX_ENTRIES)
    console.error(`[camporia:${source}]`, err)
  }
  // Batched: a fault in the frame loop must not write to storage sixty times a second
  if (!saveTimer && typeof window !== 'undefined') saveTimer = window.setTimeout(save, known ? 2000 : 0)
}

export function readErrorLog(): readonly LoggedError[] {
  return load()
}

export function clearErrorLog(): void {
  entries = []
  save()
}

/** Adds a line of context (GPU, quality, frame rate…) to the next report. */
export function setDiagnosticFact(name: string, value: string | number | boolean): void {
  facts[name] = value
}

export function buildReport(): string {
  const lines = [
    `CAMPORIA ${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''} 진단 기록 · ${new Date().toISOString()}`,
    `브라우저: ${navigator.userAgent}`,
    `화면: ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x · 터치 ${navigator.maxTouchPoints}`,
    ...Object.entries(facts).map(([k, v]) => `${k}: ${v}`),
    '',
  ]
  const list = load()
  if (list.length === 0) lines.push('기록된 오류가 없습니다.')
  for (const e of list) lines.push(`[${e.source}] ${e.message} (${e.count}회, 마지막 ${e.last})`, e.stack, '')
  return lines.join('\n')
}

/** Catches what no try/catch saw. */
export function installErrorCapture(): void {
  window.addEventListener('error', (e) => {
    if (e.error) recordError('window', e.error)
  })
  window.addEventListener('unhandledrejection', (e) => recordError('promise', e.reason))
}
