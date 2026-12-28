import { useEngine } from '../../engine/EngineContext'
import { useGameStore } from '../../store/gameStore'

/** A small choice that rises from the bottom, so what it is about stays in view above it. */
export function ScenarioSheet() {
  const engine = useEngine()
  const scenario = useGameStore((s) => s.activeScenario)
  if (!scenario) return null
  return (
    <div className="scenario-sheet" role="dialog" aria-modal="true" aria-label={scenario.title} id={`scenario-${scenario.id}`}>
      <h3>
        {scenario.emoji} {scenario.title}
      </h3>
      <p>{scenario.prompt}</p>
      <div className="scenario-options">
        {scenario.choices.map((c) => (
          <button key={c.id} id={`btn-choice-${c.id}`} type="button" onClick={() => engine.current?.chooseScenarioOption(c.id)}>
            <b>{c.label}</b>
            <small>{c.desc}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
