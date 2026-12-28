import { Eye, Flame, User } from 'lucide-react'
import { VISITOR_BY_BIOME } from '../../engine/BiomeVisitorSystem'
import { useEngine } from '../../engine/EngineContext'
import { useGameStore } from '../../store/gameStore'
import { josa } from '../../utils/korean'
import { WardrobePanel } from '../WardrobePanel'
import { AnimalStage } from './AnimalStage'
import { CoffeeStage } from './CoffeeStage'
import { EmoteWheel, LieStage } from './Emotes'
import { FireStage, MallowStage } from './FireStage'
import { PlayStage } from './PlayStage'
import { ScenarioSheet } from './ScenarioSheet'
import { StarStage } from './StarStage'
import { TentStage } from './TentStage'

function SeatedBar() {
  const perspective = useGameStore((s) => s.seatedPerspective)
  const hasFire = useGameStore((s) => (s.biomeGearMap[s.biomeId] ?? []).some((g) => g.itemId === 'firepit'))
  const s = useGameStore.getState
  const first = perspective === 'first_person'
  return (
    <div className="seated-bar glass-strong">
      <button type="button" className="dock-action-btn" onClick={() => s().setPerspective(first ? 'third_person' : 'first_person')}>
        {first ? <User size={15} /> : <Eye size={15} />}
        <span>{first ? '3인칭' : '1인칭'}</span>
      </button>
      {hasFire && (
        <button
          type="button"
          className="dock-action-btn primary"
          onClick={() => {
            s().setActiveActivity('fire_gaze')
            s().setFireFocusMode(true)
          }}
        >
          <Flame size={15} />
          <span>불멍</span>
        </button>
      )}
      <button id="btn-stand-up" type="button" className="dock-action-btn" onClick={() => s().standUp()}>
        일어나기
      </button>
    </div>
  )
}

/** The [E] prompt: whichever is closer, a friend or a piece of gear. */
function NearbyPrompt() {
  const engine = useEngine()
  const gear = useGameStore((s) => s.nearbyInteraction)
  const animal = useGameStore((s) => s.nearbyAnimal)
  const friend = animal && (!gear || animal.distance <= gear.distance + 0.6) ? animal : null
  const label = friend ? `${friend.emoji} ${josa(friend.name, '과', '와')} 놀기` : gear?.label
  if (!label) return null
  return (
    <button id="btn-interact-nearby" type="button" className="interaction-prompt glass-strong" onClick={() => engine.current?.triggerNearbyInteraction()}>
      <span className="key-cap">E</span>
      <span>{label}</span>
    </button>
  )
}

/** Shows the one interface that belongs to what the camper is doing right now. */
export function ActivityLayer() {
  const engine = useEngine()
  const activity = useGameStore((s) => s.activeActivity)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const emote = useGameStore((s) => s.emote)
  const biomeId = useGameStore((s) => s.biomeId)
  const hovered = useGameStore((s) => s.hoveredGear)
  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const free = !activity && cameraMode !== 'seated' && cameraMode !== 'tent_rest'

  return (
    <>
      {hovered && (!activity || activity === 'biome_game') && (
        <div className="hover-gear-badge glass-panel">
          <span>{hovered.isVisitor ? hovered.label : `클릭 · ${hovered.label}`}</span>
        </div>
      )}
      {cameraMode === 'seated' && !activity && <SeatedBar />}
      {free && emote !== 'lie' && <NearbyPrompt />}
      {free && <EmoteWheel />}
      {free && emote === 'lie' && <LieStage />}

      {activity === 'fire_gaze' && <FireStage />}
      {activity === 'marshmallow' && <MallowStage />}
      {activity === 'coffee' && <CoffeeStage />}
      {activity === 'tent' && <TentStage />}
      {activity === 'stargaze' && <StarStage />}
      {activity === 'visitor' && <AnimalStage key={VISITOR_BY_BIOME[biomeId]?.id ?? biomeId} />}
      {activity === 'biome_game' && <PlayStage />}
      {activity === 'wardrobe' && (
        <WardrobePanel onClose={() => setActiveActivity(null)} onPlayChime={() => engine.current?.audio.playNote(659.25)} />
      )}
      <ScenarioSheet />
    </>
  )
}
