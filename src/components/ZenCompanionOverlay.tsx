import {
  CloudRain,
  Coffee,
  Orbit,
  Pause,
  Play,
  Snowflake,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useGameStore } from '../store/gameStore'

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
 * working, doing 4-4-6 breathing meditation, or enjoying cinematic auto-orbit campfire views.
 */
export function ZenCompanionOverlay({ active, onClose, onTimerComplete }: ZenCompanionOverlayProps) {
  const weather = useGameStore((s) => s.weather)
  const audioMuted = useGameStore((s) => s.audioMuted)
  const zenAutoOrbit = useGameStore((s) => s.zenAutoOrbit)

  const setWeather = useGameStore((s) => s.setWeather)
  const toggleMute = useGameStore((s) => s.toggleMute)
  const setZenAutoOrbit = useGameStore((s) => s.setZenAutoOrbit)

  const [modeMins, setModeMins] = useState(25)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [elapsedIdleSec, setElapsedIdleSec] = useState(0)
  const [running, setRunning] = useState(true)
  const [breathGuide, setBreathGuide] = useState(false)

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

  // 14-second 4-4-6 calming breath cycle
  const cycleSec = elapsedIdleSec % 14
  const breathPhase =
    cycleSec < 4 ? '들이쉬기 (4초)' : cycleSec < 8 ? '잠시 머무르기 (4초)' : '천천히 내쉬기 (6초)'
  const breathScale = cycleSec < 4 ? 1.18 : cycleSec < 8 ? 1.18 : 0.78

  return (
    <div className="zen-pill glass-panel" id="zen-companion-pill" role="region" aria-label="방치 힐링 모드">
      <div className="zen-top">
        <div className="zen-title">
          <Sparkles size={14} color="#f2c46d" />
          <span>방치 힐링 · 머문 시간 {Math.floor(elapsedIdleSec / 60)}분</span>
        </div>
        <button
          type="button"
          className="close-btn"
          style={{ width: 26, height: 26 }}
          onClick={onClose}
          aria-label="방치 모드 종료"
        >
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

      <div className="zen-presets" style={{ marginBottom: 8 }}>
        <button
          type="button"
          className={`zen-chip zen-chip-inline ${zenAutoOrbit ? 'active' : ''}`}
          onClick={() => setZenAutoOrbit(!zenAutoOrbit)}
          title="카메라가 캠핑장 주위를 천천히 회전합니다"
        >
          <Orbit size={13} />
          <span>자동 궤도</span>
        </button>
        <button
          type="button"
          className={`zen-chip zen-chip-inline ${breathGuide ? 'active' : ''}`}
          onClick={() => setBreathGuide((b) => !b)}
          title="4-4-6 이완 호흡 가이드"
        >
          <Wind size={13} />
          <span>4-4-6 호흡</span>
        </button>
      </div>

      <div className="zen-icon-row">
        <button
          type="button"
          className={`zen-chip zen-chip-inline ${weather === 'clear' ? 'active' : ''}`}
          onClick={() => setWeather('clear')}
          title="맑음"
          aria-label="맑음"
        >
          <Sun size={13} />
        </button>
        <button
          type="button"
          className={`zen-chip zen-chip-inline ${weather === 'rain' ? 'active' : ''}`}
          onClick={() => setWeather('rain')}
          title="빗소리"
          aria-label="빗소리"
        >
          <CloudRain size={13} />
        </button>
        <button
          type="button"
          className={`zen-chip zen-chip-inline ${weather === 'snow' ? 'active' : ''}`}
          onClick={() => setWeather('snow')}
          title="눈송이"
          aria-label="눈송이"
        >
          <Snowflake size={13} />
        </button>
        <button
          type="button"
          className="zen-chip zen-chip-inline"
          onClick={toggleMute}
          title={audioMuted ? '소리 켜기' : '음소거'}
          aria-label="음소거"
        >
          {audioMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>
      </div>

      {breathGuide && (
        <div className="zen-breath-box">
          <div className="zen-breath-orb" style={{ transform: `scale(${breathScale})` }} />
          <span>{breathPhase}</span>
        </div>
      )}

      <div className="zen-footer">
        <Coffee size={12} />
        <span>화면을 켜둔 채 쉬거나 작업해 보세요</span>
      </div>
    </div>
  )
}
