import { Coffee, Pause, Play, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'

interface ZenCompanionOverlayProps {
  active: boolean
  onClose: () => void
  onTimerComplete: () => void
}

const PRESETS = [
  { label: '무제한 불멍', mins: 0 },
  { label: '15분 쉼', mins: 15 },
  { label: '25분 집중', mins: 25 },
  { label: '45분 깊은 힐링', mins: 45 },
]

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * Ambient Leave-It-Running Healing Companion (inspired by Spirit City / Virtual Cottage).
 * Minimizes HUD clutter so players can keep CAMPORIA open for hours while studying,
 * working, or simply enjoying the organic firelight and natural soundscape.
 */
export function ZenCompanionOverlay({ active, onClose, onTimerComplete }: ZenCompanionOverlayProps) {
  const [modeMins, setModeMins] = useState(25)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [elapsedIdleSec, setElapsedIdleSec] = useState(0)
  const [running, setRunning] = useState(true)

  useEffect(() => {
    if (!active || !running) return
    const id = window.setInterval(() => {
      setElapsedIdleSec((e) => e + 1)
      if (modeMins > 0) {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            setRunning(false)
            onTimerComplete()
            return 0
          }
          return prev - 1
        })
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [active, running, modeMins, onTimerComplete])

  if (!active) return null

  const selectPreset = (mins: number) => {
    setModeMins(mins)
    setSecondsLeft(mins * 60)
    setRunning(true)
  }

  return (
    <div className="zen-pill glass-panel" id="zen-companion-pill" role="region" aria-label="방치 힐링 모드">
      <div className="zen-top">
        <div className="zen-title">
          <Sparkles size={14} color="#f2c46d" />
          <span>방치 힐링 · 머문 시간 {Math.floor(elapsedIdleSec / 60)}분</span>
        </div>
        <button type="button" className="close-btn" style={{ width: 26, height: 26 }} onClick={onClose} aria-label="방치 모드 종료">
          <X size={13} />
        </button>
      </div>

      <div className="zen-clock-row">
        <span className="zen-clock">
          {modeMins === 0 ? formatClock(elapsedIdleSec) : formatClock(secondsLeft)}
        </span>
        <button
          type="button"
          className="dock-action-btn primary"
          style={{ height: 32, padding: '0 12px' }}
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause size={13} /> : <Play size={13} />}
          <span>{running ? '일시정지' : '계속'}</span>
        </button>
      </div>

      <div className="zen-presets">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className={`zen-chip ${modeMins === p.mins ? 'active' : ''}`}
            onClick={() => selectPreset(p.mins)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="zen-footer">
        <Coffee size={12} />
        <span>화면을 켜둔 채 쉬거나 작업해 보세요</span>
      </div>
    </div>
  )
}
