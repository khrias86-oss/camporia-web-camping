import { X } from 'lucide-react'
import { useEngine } from '../engine/EngineContext'
import { FIRST_CAMP, guideStep, type GuideStep } from '../game/firstCamp'
import { useGameStore } from '../store/gameStore'
import { useProgressStore } from '../store/progressStore'

/** One quiet line under the camper's name. It can do the thing for you, or be sent away. */
export function FirstCampGuide() {
  const engine = useEngine()
  const step = guideStep(useProgressStore((s) => s.guide))
  const dismiss = useProgressStore((s) => s.dismissGuide)
  const busy = useGameStore((s) => !!s.selectedGearToPlace || !!s.activeScenario)
  if (!step || busy) return null

  const act: Record<GuideStep['id'], () => void> = {
    pitch: () => engine.current?.applyRecommendedPreset(),
    sit: () => engine.current?.sitByTheFire(),
    roast: () => engine.current?.roastByTheFire(),
    greet: () => engine.current?.openVisitorInteraction(),
  }
  return (
    <div className="first-camp glass-strong" id="first-camp" role="status">
      <p>{step.text}</p>
      <button id="btn-guide-do" type="button" className="first-camp-do" onClick={act[step.id]}>
        {step.action}
      </button>
      <button id="btn-guide-off" type="button" className="first-camp-off" onClick={dismiss} aria-label="안내 끄고 혼자 둘러보기" title="혼자 둘러볼게요">
        <X size={15} />
      </button>
      <span className="first-camp-dots" aria-label={`${FIRST_CAMP.length}가지 중 ${FIRST_CAMP.indexOf(step) + 1}번째`}>
        {FIRST_CAMP.map((s) => (
          <i key={s.id} className={s === step ? 'now' : ''} />
        ))}
      </span>
    </div>
  )
}
