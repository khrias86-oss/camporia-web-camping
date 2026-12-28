import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface StageChip {
  id: string
  icon: ReactNode
  label: string
  active?: boolean
  /** Opens above the chips. Only one tray is ever open. */
  tray?: ReactNode
  onPress?: () => void
}

interface StageProps {
  id: string
  label: string
  /** One short line. Fades away with everything else once you stop touching the screen. */
  caption?: ReactNode
  closeLabel?: string
  onClose: () => void
  chips?: StageChip[]
  /** The one thing to press right now. */
  action?: ReactNode
  /** Keep the controls up, e.g. while a choice is waiting. */
  pinned?: boolean
  /** Step aside completely: something worth watching is happening. */
  quiet?: boolean
  /** The canvas is only for looking here, so a tap on it shows or hides the controls. */
  tapToggles?: boolean
  /** Leaves the lower left free for the walking stick. */
  walking?: boolean
  /** Something sits in the top left corner; the caption makes room on short screens. */
  tagged?: boolean
  children?: ReactNode
}

const REST_AFTER_MS = 4600

/**
 * Frame around an activity. The scene is the interface: a caption at the top, one row of chips at the bottom,
 * nothing in between, and all of it melts away while the player is simply watching.
 */
export function Stage({
  id,
  label,
  caption,
  closeLabel = '닫기',
  onClose,
  chips = [],
  action,
  pinned = false,
  quiet = false,
  tapToggles = false,
  walking = false,
  tagged = false,
  children,
}: StageProps) {
  const [awake, setAwake] = useState(true)
  const [openTray, setOpenTray] = useState<string | null>(null)
  const timer = useRef(0)
  const awakeRef = useRef(true)

  const tray = chips.find((c) => c.id === openTray)?.tray
  const hold = pinned || !!tray

  useEffect(() => {
    const set = (v: boolean) => {
      awakeRef.current = v
      setAwake(v)
    }
    const rest = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        // Never pull the controls away from someone typing
        if (!(document.activeElement instanceof HTMLTextAreaElement)) set(false)
      }, REST_AFTER_MS)
    }
    let down: { x: number; y: number; wasAwake: boolean } | null = null
    const onDown = (e: PointerEvent) => {
      const onCanvas = e.target instanceof HTMLCanvasElement
      down = onCanvas ? { x: e.clientX, y: e.clientY, wasAwake: awakeRef.current } : null
      if (!onCanvas || !tapToggles) set(true)
      rest()
    }
    const onUp = (e: PointerEvent) => {
      if (tapToggles && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) {
        set(!down.wasAwake)
        setOpenTray(null)
      }
      down = null
      rest()
    }
    const onKey = () => {
      set(true)
      rest()
    }
    rest()
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer.current)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [tapToggles])

  const shown = (awake || hold) && !quiet

  return (
    <section
      id={id}
      className={`stage ${shown ? '' : 'resting'} ${walking ? 'walking' : ''} ${tagged ? 'tagged' : ''}`}
      aria-label={label}
      data-stage={label}
    >
      <button type="button" className="stage-close" onClick={onClose} aria-label={closeLabel} title={closeLabel}>
        <X size={20} />
      </button>
      {caption && (
        <p className="stage-caption" aria-live="polite">
          <span>{caption}</span>
        </p>
      )}
      {children}
      <div className="stage-foot">
        {tray && <div className="stage-tray">{tray}</div>}
        {action && <div className="stage-action">{action}</div>}
        {chips.length > 0 && (
          <div className="stage-chips" role="toolbar" aria-label={`${label} 도구`}>
            {chips.map((c) => (
              <button
                key={c.id}
                id={`stage-${c.id}`}
                type="button"
                className={`stage-chip ${c.active || openTray === c.id ? 'active' : ''}`}
                aria-expanded={c.tray ? openTray === c.id : undefined}
                onClick={() => {
                  setOpenTray(c.tray && openTray !== c.id ? c.id : null)
                  c.onPress?.()
                }}
              >
                <span className="stage-chip-icon">{c.icon}</span>
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
