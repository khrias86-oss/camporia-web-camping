import { useState } from 'react'
import { emitCampEvent } from '../../game/campEvents'
import { useEngine } from '../../engine/EngineContext'
import { useGameStore, type FireColorMode, type PotDishType } from '../../store/gameStore'
import { josa } from '../../utils/korean'
import { Stage, type StageChip } from './Stage'

const POWDERS: Array<{ id: FireColorMode; label: string; dot: string }> = [
  { id: 'natural', label: '참나무', dot: 'radial-gradient(circle at 50% 70%,#ffd98a,#ff8a1f 55%,#c22c08)' },
  { id: 'aurora', label: '오로라', dot: 'radial-gradient(circle at 50% 70%,#a8ffe4,#16cf9f 55%,#5c33d6)' },
  { id: 'sapphire', label: '사파이어', dot: 'radial-gradient(circle at 50% 70%,#b0e0ff,#2785ea 55%,#1c2cb0)' },
  { id: 'rose', label: '로즈', dot: 'radial-gradient(circle at 50% 70%,#ffcfe2,#ea4a90 55%,#9c1a56)' },
  { id: 'prism', label: '프리즘', dot: 'conic-gradient(#2de6b5,#3ba6ff,#ff6ba8,#ffe48f,#2de6b5)' },
]

const DISHES: Array<{ id: PotDishType; emoji: string; label: string }> = [
  { id: 'ramen', emoji: '🍜', label: '얼큰 라면' },
  { id: 'oden', emoji: '🍢', label: '어묵탕' },
  { id: 'stew', emoji: '🍲', label: '부대찌개' },
]

export function FireStage() {
  const engine = useEngine()
  const fireLevel = useGameStore((s) => s.fireLevel)
  const color = useGameStore((s) => s.fireColorMode)
  const cooking = useGameStore((s) => s.potCooking)
  const dish = useGameStore((s) => s.potDish)
  const s = useGameStore.getState

  const whoosh = () => engine.current?.audio.playFireWhoosh()

  const chips: StageChip[] = [
    {
      id: 'wood',
      icon: '🪵',
      label: `장작 ${'●'.repeat(fireLevel)}${'○'.repeat(3 - fireLevel)}`,
      onPress: () => {
        s().stokeFire()
        whoosh()
      },
    },
    {
      id: 'powder',
      icon: '🎨',
      label: '불꽃색',
      tray: (
        <div className="tray-row">
          {POWDERS.map((p) => (
            <button
              key={p.id}
              id={`btn-powder-${p.id}`}
              type="button"
              className={`tray-orb ${color === p.id ? 'active' : ''}`}
              onClick={() => {
                s().throwFirePowder(p.id)
                whoosh()
              }}
            >
              <i style={{ background: p.dot }} />
              {p.label}
            </button>
          ))}
        </div>
      ),
    },
    { id: 'mallow', icon: '🍡', label: '마시멜로', onPress: () => s().setActiveActivity('marshmallow') },
    {
      id: 'cook',
      icon: '🍲',
      label: cooking ? '끓는 중' : '요리',
      active: cooking,
      tray: (
        <div className="tray-row">
          {DISHES.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`tray-pill ${cooking && dish === d.id ? 'active' : ''}`}
              onClick={() => {
                s().setPotDish(d.id)
                engine.current?.audio.playNote(440)
                s().showToast(`${d.emoji} ${josa(d.label, '을', '를')} 보글보글 끓이기 시작했어요`)
              }}
            >
              {d.emoji} {d.label}
            </button>
          ))}
          {cooking && (
            <button type="button" className="tray-pill" onClick={() => s().togglePotCooking()}>
              냄비 내리기
            </button>
          )}
        </div>
      ),
    },
    { id: 'pack', icon: '🎒', label: '수납', onPress: () => engine.current?.packGearByType('firepit') },
  ]

  return (
    <Stage
      id="activity-firepit"
      label="불멍"
      caption="밀어서 둘러보고, 톡 쳐서 버튼을 숨겨요"
      onClose={() => s().setActiveActivity(null)}
      chips={chips}
      tapToggles
    />
  )
}

const GOLDEN: [number, number] = [56, 82]

function describe(v: number): string {
  if (v < 6) return '화면을 꾹 눌러 불에 넣어 보세요'
  if (v < 30) return '아직 말랑하고 하얘요'
  if (v < GOLDEN[0]) return '가장자리가 노릇해지고 있어요'
  if (v <= GOLDEN[1]) return '황금빛이에요. 지금 먹으면 딱!'
  if (v < 100) return '조금 탔지만 그것도 캠핑의 맛'
  return '숯이 됐어요… 바삭한 추억이네요'
}

export function MallowStage() {
  const roast = useGameStore((s) => s.marshmallowRoast)
  const roasting = useGameStore((s) => s.roasting)
  const [eaten, setEaten] = useState(0)
  const s = useGameStore.getState
  const engine = useEngine()

  const eat = () => {
    const v = s().marshmallowRoast
    const perfect = v >= GOLDEN[0] && v <= GOLDEN[1]
    emitCampEvent({ type: 'marshmallow', perfect })
    engine.current?.audio.playNote(perfect ? 783.99 : 587.33)
    s().showToast(
      v < 30
        ? '🍡 폭신하고 달콤한 생 마시멜로!'
        : v < GOLDEN[0]
          ? '🍡 따뜻하게 말랑해진 바닐라 마시멜로'
          : perfect
            ? '🍡 완벽한 골든 브라운! 겉은 바삭, 속은 사르르'
            : '🍡 바삭한 숯불 마시멜로! 캠핑에서만 맛보는 낭만이죠'
    )
    s().setMarshmallowRoast(0)
    setEaten((n) => n + 1)
  }

  return (
    <Stage
      id="activity-marshmallow"
      label="마시멜로 굽기"
      caption={eaten > 0 && roast < 1 ? '새 마시멜로예요. 꾹 눌러 한 번 더' : describe(roast)}
      closeLabel="불멍으로 돌아가기"
      onClose={() => {
        s().setActiveActivity('fire_gaze')
        s().setFireFocusMode(true)
      }}
      pinned
      action={
        roast >= 6 && !roasting ? (
          <button id="btn-eat-mallow" type="button" className="stage-primary" onClick={eat}>
            🍡 먹기
          </button>
        ) : undefined
      }
    >
      <button type="button" className="hold-key" aria-pressed={roasting} onClick={() => s().setRoasting(!roasting)}>
        {roasting ? '불에서 꺼내기' : '불에 넣기'}
      </button>
      <div className="toast-gauge" role="meter" aria-label="구워진 정도" aria-valuenow={Math.round(roast)} aria-valuemin={0} aria-valuemax={100}>
        <span className="gold" style={{ left: `${GOLDEN[0]}%`, width: `${GOLDEN[1] - GOLDEN[0]}%` }} />
        <i style={{ left: `${roast}%` }} />
      </div>
    </Stage>
  )
}
