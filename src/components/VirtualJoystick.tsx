import { useRef, useState } from 'react'

interface VirtualJoystickProps {
  onMove: (x: number, z: number) => void
}

const MAX_RADIUS = 36

/**
 * Ergonomic floating analog thumbstick for mobile touch AND one-handed mouse play.
 * Output convention matches PlayerController:
 *  - x > 0 => left, x < 0 => right (screen-left/right mapped cleanly)
 *  - z > 0 => forward, z < 0 => backward
 */
export function VirtualJoystick({ onMove }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const activePointerId = useRef<number | null>(null)

  const updateFromClient = (clientX: number, clientY: number) => {
    const base = baseRef.current
    if (!base) return
    const rect = base.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let dx = clientX - cx
    let dy = clientY - cy
    const dist = Math.hypot(dx, dy)
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS
      dy = (dy / dist) * MAX_RADIUS
    }
    setKnob({ x: dx, y: dy })
    // Screen right (+dx) => player right (-inputX); Screen up (-dy) => player forward (+inputZ)
    onMove(-dx / MAX_RADIUS, -dy / MAX_RADIUS)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointerId.current = e.pointerId
    updateFromClient(e.clientX, e.clientY)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return
    e.stopPropagation()
    updateFromClient(e.clientX, e.clientY)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return
    e.stopPropagation()
    activePointerId.current = null
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  return (
    <div
      id="virtual-joystick"
      ref={baseRef}
      className="joystick-base glass-panel"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="application"
      aria-label="이동 조이스틱"
    >
      <span className="joy-dir joy-n">▲</span>
      <span className="joy-dir joy-s">▼</span>
      <span className="joy-dir joy-w">◀</span>
      <span className="joy-dir joy-e">▶</span>
      <div
        className="joystick-knob"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  )
}
