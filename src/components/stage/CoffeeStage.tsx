import { BREWS, BREW_BY_ID } from '../../config/brews'
import { useEngine } from '../../engine/EngineContext'
import { useGameStore } from '../../store/gameStore'
import { useProgressStore } from '../../store/progressStore'
import { Stage, type StageChip } from './Stage'

export function CoffeeStage() {
  const engine = useEngine()
  const blend = useGameStore((s) => s.coffeeBlend)
  const brew = useGameStore((s) => s.brew)
  const progress = useGameStore((s) => Math.round(s.coffeeBrewProgress))
  const stars = useProgressStore((s) => s.brewStars)
  const s = useGameStore.getState
  const spec = BREW_BY_ID[blend]
  const done = brew.grade > 0
  const untouched = brew.phase === 'bloom' && progress < 2

  const caption = done
    ? `“${spec.notes[(brew.grade || 1) - 1]}”`
    : brew.phase === 'bloom'
      ? untouched
        ? '드리퍼 가운데를 눌러 살살 적셔 주세요'
        : '좋아요, 가운데를 촉촉하게…'
      : brew.phase === 'rest'
        ? '손을 떼고, 부푸는 걸 잠시 지켜보세요'
        : brew.onGuide
          ? '물줄기가 딱 맞아요. 그대로 천천히'
          : `빛을 따라 ${spec.gesture}`

  const pick = (id: (typeof BREWS)[number]['id']) => {
    if (id === blend) engine.current?.brewAgain()
    else s().setCoffeeBlend(id)
  }

  const chips: StageChip[] =
    untouched || done
      ? BREWS.map((b) => ({
          id: `blend-${b.id}`,
          icon: b.emoji,
          label: `${b.label}${stars[b.id] ? ` ${'★'.repeat(stars[b.id])}` : ''}`,
          active: blend === b.id && !done,
          onPress: () => pick(b.id),
        }))
      : []
  if (untouched) chips.push({ id: 'pour-auto', icon: '🫖', label: '지켜보기', onPress: () => engine.current?.pourForMe() })
  if (untouched || done) chips.push({ id: 'pack', icon: '🎒', label: '수납', onPress: () => engine.current?.packGearByType('table') })

  return (
    <Stage id="activity-coffee" label="핸드드립" caption={caption} onClose={() => s().setActiveActivity(null)} chips={chips} pinned>
      <div className={`pour-ring ${brew.onGuide && !done ? 'steady' : ''}`} aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>
      {done && (
        <div className="cup-stars" role="status" aria-label={`별 ${brew.grade}개`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={n <= brew.grade ? 'on' : ''} style={{ animationDelay: `${n * 0.16}s` }}>
              ★
            </span>
          ))}
        </div>
      )}
    </Stage>
  )
}
