import { useEffect, useRef, useState } from 'react'

interface VirtualJoystickProps {
  onMove: (x: number, z: number) => void
}

const MAX_RADIUS = 42
const DEADZONE = 0.1

/**
 * AAA Floating Dynamic Thumbstick for Mobile & One-Handed Play.
 * - Generous invisible left-bottom touch zone: wherever your thumb lands, the ring centers right under it!
 * - Smooth 10% deadzone prevents micro-drift.
 * - Pushing past 85% outer radius smoothly activates cozy sprint/jog with golden rim feedback!
 * - Completely isolated pointerId so right thumb can orbit the 3D camera simultaneously.
 */
export function VirtualJoystick({ onMove }: VirtualJoystickProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null)
  const originRef = useRef<{ x: number; y: number } | null>(null)
  const activePointerId = useRef<number | null>(null)

  const [active, setActive] = useState(false)
  const [sprinting, setSprinting] = useState(false)
  const [baseOffset, setBaseOffset] = useState({ x: 0, y: 0 })
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  // A menu can open while the thumb is still down; without this the camper would keep walking behind it
  useEffect(() => () => onMove(0, 0), [onMove])

  const updateFromClient = (clientX: number, clientY: number) => {
    const origin = originRef.current
    if (!origin) return
    let dx = clientX - origin.x
    let dy = clientY - origin.y
    const dist = Math.hypot(dx, dy)
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS
      dy = (dy / dist) * MAX_RADIUS
    }
    setKnob({ x: dx, y: dy })

    const ratio = Math.min(1, dist / MAX_RADIUS)
    if (ratio < DEADZONE) {
      setSprinting(false)
      onMove(0, 0)
      return
    }

    const isOuterSprint = ratio > 0.86
    setSprinting(isOuterSprint)
    const scaled = isOuterSprint ? 1.18 : (ratio - DEADZONE) / (1 - DEADZONE)
    const dirX = dist > 0.01 ? dx / dist : 0
    const dirY = dist > 0.01 ? dy / dist : 0
    // Screen right (+dirX) => player right (-inputX); Screen up (-dirY) => player forward (+inputZ)
    onMove(-dirX * scaled, -dirY * scaled)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.preventDefault()
    const zone = zoneRef.current
    if (!zone) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // The finger was already gone; the move and up handlers still work without capture
    }
    activePointerId.current = e.pointerId

    const rect = zone.getBoundingClientRect()
    const defaultCx = rect.left + 64
    const defaultCy = rect.bottom - 64

    // On touch, float ring directly under the player's thumb (clamped cleanly inside safe touch zone)
    if (e.pointerType === 'touch') {
      const clampedX = Math.max(rect.left + 44, Math.min(rect.right - 44, e.clientX))
      const clampedY = Math.max(rect.top + 44, Math.min(rect.bottom - 44, e.clientY))
      originRef.current = { x: clampedX, y: clampedY }
      setBaseOffset({ x: clampedX - defaultCx, y: clampedY - defaultCy })
      setKnob({ x: 0, y: 0 })
    } else {
      originRef.current = { x: defaultCx, y: defaultCy }
      setBaseOffset({ x: 0, y: 0 })
      updateFromClient(e.clientX, e.clientY)
    }
    setActive(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return
    e.stopPropagation()
    updateFromClient(e.clientX, e.clientY)
  }

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return
    e.stopPropagation()
    activePointerId.current = null
    originRef.current = null
    setActive(false)
    setSprinting(false)
    setBaseOffset({ x: 0, y: 0 })
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  return (
    <div
      id="virtual-joystick-zone"
      ref={zoneRef}
      className="joystick-zone"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      role="application"
      aria-label="이동 조이스틱 영역"
    >
      <div
        id="virtual-joystick"
        className={`joystick-base glass-panel ${active ? 'active' : ''} ${sprinting ? 'sprinting' : ''}`}
        style={{ transform: `translate(${baseOffset.x}px, ${baseOffset.y}px)` }}
      >
        <span className="joy-dir joy-n">▲</span>
        <span className="joy-dir joy-s">▼</span>
        <span className="joy-dir joy-w">◀</span>
        <span className="joy-dir joy-e">▶</span>
        <div
          className="joystick-knob"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
        {sprinting && <span className="joy-sprint-tag">달리기</span>}
      </div>
    </div>
  )
}
