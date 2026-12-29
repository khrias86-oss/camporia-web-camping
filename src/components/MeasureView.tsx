import { useEffect, useRef, useState } from 'react'
import { getDeviceClass } from '../diagnostics/device'
import { PLACE } from '../game/almanac'
import { useGameStore } from '../store/gameStore'

interface Row {
  frames: number
  seconds: number
  /** Longest single wait since settling in, in milliseconds. */
  worst: number
  /** Longest single wait in the three seconds after arriving. */
  entry: number
}

const ARRIVING_MS = 3000
const round = Math.round

/** Opened only by adding `?measure` to the address: how fast each camp runs on this very device. */
export function MeasureView() {
  const rows = useRef<Record<string, Row>>({})
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let since = last
    let shown = last
    const camp = { id: '' }
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const ms = now - last
      last = now
      const { biomeId, hasEnteredWorld, quality } = useGameStore.getState()
      // Time spent in another app is not a slow frame
      if (!hasEnteredWorld || document.visibilityState !== 'visible' || ms > 5000) {
        since = now
        return
      }
      if (camp.id !== biomeId) {
        camp.id = biomeId
        since = now - ms
      }
      const row = (rows.current[biomeId] ??= { frames: 0, seconds: 0, worst: 0, entry: 0 })
      if (now - since < ARRIVING_MS) row.entry = Math.max(row.entry, ms)
      else {
        row.frames++
        row.seconds += ms / 1000
        row.worst = Math.max(row.worst, ms)
      }
      if (now - shown < 500) return
      shown = now
      const canvas = document.querySelector('canvas')
      setText(
        [
          `${__APP_VERSION__} · ${getDeviceClass()} · ${quality} · ${canvas?.width}×${canvas?.height}`,
          ...Object.entries(rows.current).map(
            ([id, r]) => `${PLACE[id]}: 초당 ${r.seconds > 1 ? round(r.frames / r.seconds) : '…'}장 · 가장 긴 멈춤 ${round(r.worst)}ms · 진입 ${round(r.entry)}ms · ${round(r.seconds)}초`
          ),
        ].join('\n')
      )
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="measure-view" id="measure-view">
      <pre>{text || '캠핑장에 들어가면 재기 시작해요'}</pre>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(`${text}\n${navigator.userAgent}`).then(() => setCopied(true)).catch(() => undefined)
        }}
      >
        {copied ? '복사했어요' : '결과 복사'}
      </button>
    </div>
  )
}
