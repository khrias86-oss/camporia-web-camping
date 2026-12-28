import { useState } from 'react'
import { useGameStore, type EmoteId } from '../../store/gameStore'
import { Stage } from './Stage'

const EMOTES: Array<{ id: EmoteId; emoji: string; label: string }> = [
  { id: 'lie', emoji: '🌌', label: '눕기' },
  { id: 'sit', emoji: '🧘', label: '앉기' },
  { id: 'wave', emoji: '👋', label: '인사' },
  { id: 'dance', emoji: '💃', label: '춤' },
  { id: 'stretch', emoji: '🙆', label: '기지개' },
]

/** Things a body can do anywhere, with no gear at all. */
export function EmoteWheel() {
  const [open, setOpen] = useState(false)
  const emote = useGameStore((s) => s.emote)
  const setEmote = useGameStore((s) => s.setEmote)
  const standing = useGameStore((s) => s.cameraMode === 'third_person' || s.cameraMode === 'first_person')
  const placing = useGameStore((s) => !!s.selectedGearToPlace)
  if (!standing || placing || emote === 'lie') return null

  return (
    <div className={`emotes ${open ? 'open' : ''}`}>
      {open && (
        <div className="emote-list" role="menu" aria-label="몸짓">
          {EMOTES.map((e) => (
            <button
              key={e.id}
              id={`emote-${e.id}`}
              type="button"
              role="menuitem"
              className={emote === e.id ? 'active' : ''}
              onClick={() => {
                setEmote(emote === e.id ? null : e.id)
                setOpen(false)
              }}
            >
              <i>{e.emoji}</i>
              {e.label}
            </button>
          ))}
        </div>
      )}
      <button id="btn-emotes" type="button" className="emote-toggle" aria-expanded={open} aria-label="몸짓" onClick={() => setOpen((v) => !v)}>
        {open ? '✕' : '🙌'}
      </button>
    </div>
  )
}

/** Lying on the ground, looking up. */
export function LieStage() {
  const setEmote = useGameStore((s) => s.setEmote)
  const night = useGameStore((s) => s.hour >= 19.5 || s.hour < 5)
  return (
    <Stage
      id="activity-lie"
      label="누워서 하늘 보기"
      caption={night ? '등을 대고 누우니 별이 쏟아져요' : '풀 냄새를 맡으며 구름을 구경해요'}
      closeLabel="일어나기"
      onClose={() => setEmote(null)}
      tapToggles
    />
  )
}
