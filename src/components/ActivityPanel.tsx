import { josa } from '../utils/korean'
import {
  Coffee,
  Eye,
  Flame,
  Focus,
  Footprints,
  Gift,
  Heart,
  MessageCircle,
  Moon,
  Sparkles,
  Sunrise,
  Sunset,
  Tent,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { CONSTELLATIONS } from '../config/constellations'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import {
  generateVisitorDialogue,
  SNACK_CATALOG,
  VISITOR_BY_BIOME,
  type DialogueTopic,
  type SnackId,
} from '../engine/BiomeVisitorSystem'
import {
  getAnimalBondLevel,
  getAnimalBondTitle,
  useGameStore,
  type AnimalBehaviorMode,
  type CoffeeBlendType,
  type FireColorMode,
  type PotDishType,
} from '../store/gameStore'
import { BiomeMiniGames } from './BiomeMiniGames'
import { WardrobePanel } from './WardrobePanel'

import { emitCampEvent } from '../game/campEvents'
import type { GearId } from '../config/gearCatalog'

interface ActivityPanelProps {
  onInteract: () => void
  onCelebrateVisitor: () => void
  onFeedAnimal: (snackId: SnackId) => void
  onPetAnimal: () => { reply: string; leveledUp: boolean; nextLevel: number } | undefined
  onSetAnimalBehavior: (mode: AnimalBehaviorMode) => void
  onPlayNote: (freq: number) => void
  onBondLevelUpSound: () => void
  onFireWhoosh: () => void
  onAimSky: (yaw: number, pitch: number) => void
  onTriggerWorldGame: (
    action: 'pebble' | 'cast' | 'reel' | 'aurora' | 'snowman' | 'note' | 'catch',
    value?: number
  ) => void
  onChooseScenario: (choiceId: string) => void
  onPackGear: (itemId: GearId) => void
}

const POWDER_OPTIONS: Array<{ id: FireColorMode; label: string; dot: string }> = [
  { id: 'natural', label: '참나무', dot: '#ff8c38' },
  { id: 'aurora', label: '오로라', dot: '#2de6b5' },
  { id: 'sapphire', label: '사파이어', dot: '#3ba6ff' },
  { id: 'rose', label: '로즈', dot: '#ff6ba8' },
  { id: 'prism', label: '프리즘', dot: 'linear-gradient(135deg,#2de6b5,#ff6ba8,#ffe48f)' },
]

const DISH_OPTIONS: Array<{ id: PotDishType; label: string }> = [
  { id: 'ramen', label: '🍜 얼큰 라면' },
  { id: 'oden', label: '🍢 뜨끈 어묵탕' },
  { id: 'stew', label: '🍲 부대찌개' },
]

const COFFEE_OPTIONS: Array<{ id: CoffeeBlendType; label: string; aroma: string }> = [
  { id: 'ethiopia', label: '에티오피아', aroma: '화사한 꽃향기와 깔끔한 산미' },
  { id: 'colombia', label: '콜롬비아', aroma: '고소한 견과류와 묵직한 단맛' },
  { id: 'herbal', label: '캐모마일 티', aroma: '밤에도 편안한 은은한 허브 향' },
]

const DIALOGUE_TOPICS: Array<{ id: DialogueTopic; label: string }> = [
  { id: 'scenery', label: '풍경 이야기' },
  { id: 'mood', label: '기분 묻기' },
  { id: 'secret', label: '비밀 이야기' },
]

const BEHAVIOR_OPTIONS: Array<{ id: AnimalBehaviorMode; label: string }> = [
  { id: 'patrol', label: '자유 산책' },
  { id: 'follow', label: '같이 걷기' },
  { id: 'rest', label: '불멍 휴식' },
]

export function ActivityPanel({
  onInteract,
  onCelebrateVisitor,
  onFeedAnimal,
  onPetAnimal,
  onSetAnimalBehavior,
  onPlayNote,
  onBondLevelUpSound,
  onFireWhoosh,
  onAimSky,
  onTriggerWorldGame,
  onChooseScenario,
  onPackGear,
}: ActivityPanelProps) {
  const nearby = useGameStore((s) => s.nearbyInteraction)
  const nearbyAnimal = useGameStore((s) => s.nearbyAnimal)
  const hoveredGear = useGameStore((s) => s.hoveredGear)
  const activeActivity = useGameStore((s) => s.activeActivity)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const seatedPerspective = useGameStore((s) => s.seatedPerspective)
  const fireLevel = useGameStore((s) => s.fireLevel)
  const fireColorMode = useGameStore((s) => s.fireColorMode)
  const fireFocusMode = useGameStore((s) => s.fireFocusMode)
  const potCooking = useGameStore((s) => s.potCooking)
  const potDish = useGameStore((s) => s.potDish)
  const coffeeBlend = useGameStore((s) => s.coffeeBlend)
  const marshmallowRoast = useGameStore((s) => s.marshmallowRoast)
  const coffeeBrewProgress = useGameStore((s) => s.coffeeBrewProgress)
  const coffeeReady = useGameStore((s) => s.coffeeReady)
  const discoveredConstellations = useGameStore((s) => s.discoveredConstellations)
  const animalBonds = useGameStore((s) => s.animalBonds)
  const animalGiftsClaimed = useGameStore((s) => s.animalGiftsClaimed)
  const animalBehavior = useGameStore((s) => s.animalBehavior)
  const animalStatusLabel = useGameStore((s) => s.animalStatusLabel)
  const animalFocusMode = useGameStore((s) => s.animalFocusMode)
  const wearingRaincoat = useGameStore((s) => s.wearingRaincoat)
  const snowmanBuilt = useGameStore((s) => s.snowmanBuilt)
  const biomeId = useGameStore((s) => s.biomeId)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)

  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const setPerspective = useGameStore((s) => s.setPerspective)
  const setHour = useGameStore((s) => s.setHour)
  const stokeFire = useGameStore((s) => s.stokeFire)
  const throwFirePowder = useGameStore((s) => s.throwFirePowder)
  const setFireFocusMode = useGameStore((s) => s.setFireFocusMode)
  const setAnimalFocusMode = useGameStore((s) => s.setAnimalFocusMode)
  const claimAnimalGift = useGameStore((s) => s.claimAnimalGift)
  const togglePotCooking = useGameStore((s) => s.togglePotCooking)
  const setPotDish = useGameStore((s) => s.setPotDish)
  const setCoffeeBlend = useGameStore((s) => s.setCoffeeBlend)
  const discoverConstellation = useGameStore((s) => s.discoverConstellation)
  const setMarshmallowRoast = useGameStore((s) => s.setMarshmallowRoast)
  const setCoffeeBrewProgress = useGameStore((s) => s.setCoffeeBrewProgress)
  const setCoffeeReady = useGameStore((s) => s.setCoffeeReady)
  const standUp = useGameStore((s) => s.standUp)
  const exitTent = useGameStore((s) => s.exitTent)
  const showToast = useGameStore((s) => s.showToast)
  const addJournalEntry = useGameStore((s) => s.addJournalEntry)

  const [roastingHeld, setRoastingHeld] = useState(false)
  const [pouringHeld, setPouringHeld] = useState(false)
  const [wishText, setWishText] = useState('')
  const [replyState, setReplyState] = useState<{ biomeId: string; text: string } | null>(null)
  const [selectedConstId, setSelectedConstId] = useState<string>(CONSTELLATIONS[0].id)

  const currentVisitor = VISITOR_BY_BIOME[biomeId] ?? VISITOR_BY_BIOME.mountain
  const selectedConst = CONSTELLATIONS.find((c) => c.id === selectedConstId) ?? CONSTELLATIONS[0]
  const bondPoints = animalBonds[biomeId] ?? 0
  const bondLevel = getAnimalBondLevel(bondPoints)
  const bondTitle = getAnimalBondTitle(bondLevel)
  const giftClaimed = animalGiftsClaimed.includes(biomeId)
  const visitorReply = replyState?.biomeId === biomeId ? replyState.text : null

  // Determine highest-priority diegetic [E] prompt between nearby roaming animal and nearby gear
  const promptAnimal =
    nearbyAnimal && (!nearby || nearbyAnimal.distance <= nearby.distance + 0.6) ? nearbyAnimal : null
  const promptLabel = promptAnimal
    ? `${promptAnimal.emoji} ${promptAnimal.name}와 교감하기`
    : nearby?.label ?? null

  useEffect(() => {
    if (!roastingHeld || activeActivity !== 'marshmallow') return
    const id = window.setInterval(() => {
      const next = Math.min(100, useGameStore.getState().marshmallowRoast + 2.4)
      setMarshmallowRoast(next)
    }, 50)
    return () => window.clearInterval(id)
  }, [roastingHeld, activeActivity, setMarshmallowRoast])

  useEffect(() => {
    if (!pouringHeld || activeActivity !== 'coffee') return
    const id = window.setInterval(() => {
      const next = Math.min(100, useGameStore.getState().coffeeBrewProgress + 3.2)
      setCoffeeBrewProgress(next)
      if (next >= 100) {
        setPouringHeld(false)
        setCoffeeReady(true)
        onPlayNote(659.25)
        const blendInfo = COFFEE_OPTIONS.find((b) => b.id === useGameStore.getState().coffeeBlend)
        showToast(`☕ ${blendInfo?.label ?? '핸드드립'} 완성! 1인칭 시점에서는 김이 모락모락 나는 머그컵을 볼 수 있어요`)
      }
    }, 50)
    return () => window.clearInterval(id)
  }, [pouringHeld, activeActivity, setCoffeeBrewProgress, setCoffeeReady, showToast, onPlayNote])

  const finishMarshmallow = () => {
    setRoastingHeld(false)
    const val = useGameStore.getState().marshmallowRoast
    if (val >= 6) emitCampEvent({ type: 'marshmallow', perfect: val >= 56 && val <= 82 })
    if (val < 30) {
      showToast('폭신하고 달콤한 생 마시멜로! 조금 더 구워도 좋아요')
    } else if (val < 56) {
      showToast('따뜻하게 말랑해진 바닐라 마시멜로 완성!')
    } else if (val <= 82) {
      showToast('완벽한 골든 브라운 마시멜로! 겉바속촉 최고의 맛이에요')
    } else {
      showToast('바삭한 숯불 마시멜로! 캠핑에서만 맛보는 낭만이죠')
    }
    setMarshmallowRoast(0)
  }

  return (
    <>
      {hoveredGear && (!activeActivity || activeActivity === 'biome_game') && (
        <div className="hover-gear-badge glass-panel">
          <span>{hoveredGear.isVisitor ? hoveredGear.label : `클릭 · ${hoveredGear.label}`}</span>
        </div>
      )}

      {/* Seated Quick Bar */}
      {cameraMode === 'seated' && !activeActivity && (
        <div className="seated-bar glass-strong">
          <span className="hide-xs">의자에 앉아 쉬는 중</span>
          <button
            type="button"
            className="dock-action-btn"
            style={{ height: 30, padding: '0 10px' }}
            onClick={() =>
              setPerspective(seatedPerspective === 'first_person' ? 'third_person' : 'first_person')
            }
          >
            {seatedPerspective === 'first_person' ? <User size={13} /> : <Eye size={13} />}
            <span>{seatedPerspective === 'first_person' ? '3인칭 보기' : '1인칭 보기'}</span>
          </button>
          <button
            type="button"
            className="dock-action-btn primary"
            style={{ height: 30, padding: '0 10px' }}
            onClick={() => {
              setActiveActivity('fire_gaze')
              setFireFocusMode(true)
            }}
          >
            <Flame size={13} />
            <span>불멍 집중</span>
          </button>
          <button
            id="btn-stand-up"
            type="button"
            className="dock-action-btn"
            style={{ height: 30, padding: '0 10px' }}
            onClick={standUp}
          >
            일어나기
          </button>
        </div>
      )}

      {/* Diegetic World Interaction Prompt (Prioritizes closest of Animal Companion or Camping Gear) */}
      {promptLabel && !activeActivity && cameraMode !== 'seated' && cameraMode !== 'tent_rest' && (
        <button
          id="btn-interact-nearby"
          type="button"
          className="interaction-prompt glass-strong"
          onClick={onInteract}
        >
          <span className="key-cap">E</span>
          <span>{promptLabel}</span>
        </button>
      )}

      {/* In-World 3D Cozy Mini-Games & Multi-Branch Scenario Cards */}
      {activeActivity === 'biome_game' && (
        <BiomeMiniGames
          onTriggerAction={onTriggerWorldGame}
          onChooseScenario={onChooseScenario}
          onPlayNote={onPlayNote}
        />
      )}

      {/* Cozy Tent Rest Card */}
      {activeActivity === 'tent' && (
        <aside className="activity-card glass-strong" id="activity-tent" aria-label="텐트 휴식">
          <div className="activity-header">
            <div className="activity-title">
              <Tent size={17} color="#e5a96b" />
              <span>텐트 안에서 쉬기</span>
            </div>
            <button type="button" className="close-btn" onClick={exitTent} aria-label="텐트 나오기">
              <X size={15} />
            </button>
          </div>
          <p className="activity-desc">
            아늑한 텐트 안에서 바깥 풍경과 자연의 소리를 감상하거나, 원하는 시간대까지 푹 쉬어갈 수 있어요.
          </p>
          <div className="activity-actions">
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                setHour(6.2)
                showToast('상쾌한 새벽 햇살과 함께 깨어났습니다')
              }}
            >
              <span>아침까지 잠자기 (새벽 06:10)</span>
              <Sunrise size={15} />
            </button>
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                setHour(18.0)
                showToast('황금빛 노을이 캠핑장을 물들이고 있습니다')
              }}
            >
              <span>노을 질 때까지 낮잠 (18:00)</span>
              <Sunset size={15} />
            </button>
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                setHour(22.6)
                showToast('별빛이 쏟아지는 고요한 밤이 찾아왔습니다')
              }}
            >
              <span>별밤 맞이하기 (22:35)</span>
              <Moon size={15} />
            </button>
            <button id="btn-exit-tent" type="button" className="act-btn primary" onClick={exitTent}>
              <span>텐트 밖으로 나오기</span>
            </button>
            <button type="button" className="act-btn" onClick={() => onPackGear('tent')}>
              <span>텐트 가방에 수납하기</span>
              <span>🎒</span>
            </button>
          </div>
        </aside>
      )}

      {/* Deep Firepit Play: Focus Close-Up + Magic Color Powder + Marshmallow + 3-Dish Pot */}
      {activeActivity === 'fire_gaze' && (
        <aside className="activity-card glass-strong" id="activity-firepit" aria-label="화로대 불멍 및 요리">
          <div className="activity-header">
            <div className="activity-title">
              <Flame size={17} color="#f09246" />
              <span>화로대 · 불멍 플레이</span>
            </div>
            <button
              type="button"
              className="close-btn"
              onClick={() => {
                setFireFocusMode(false)
                setActiveActivity(null)
              }}
              aria-label="닫기"
            >
              <X size={15} />
            </button>
          </div>

          <button
            id="btn-fire-focus"
            type="button"
            className={`act-btn ${fireFocusMode ? 'primary' : ''}`}
            style={{ marginBottom: 10 }}
            onClick={() => setFireFocusMode(!fireFocusMode)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Focus size={14} />
              {fireFocusMode ? '불멍 집중 클로즈업 중 (해제)' : '불멍 집중 클로즈업 뷰'}
            </span>
          </button>

          <div className="sub-label">✨ 마법 불꽃 가루 던지기 (불빛 색 실시간 변경)</div>
          <div className="powder-row">
            {POWDER_OPTIONS.map((p) => (
              <button
                key={p.id}
                id={`btn-powder-${p.id}`}
                type="button"
                className={`powder-chip ${fireColorMode === p.id ? 'active' : ''}`}
                onClick={() => {
                  throwFirePowder(p.id)
                  onFireWhoosh()
                }}
              >
                <span className="powder-dot" style={{ background: p.dot }} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          <div className="activity-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                stokeFire()
                onFireWhoosh()
              }}
            >
              <span>새 장작 던져넣기</span>
              <span>화력 {fireLevel}단계</span>
            </button>

            <button
              type="button"
              className="act-btn"
              onClick={() => {
                setMarshmallowRoast(0)
                setActiveActivity('marshmallow')
              }}
            >
              <span>꼬치 마시멜로 굽기</span>
              <Sparkles size={14} />
            </button>

            <div className="sub-label" style={{ marginTop: 4 }}>
              🍲 삼각대 캠핑 냄비 요리
            </div>
            <div className="mini-tab-row" style={{ marginBottom: 4 }}>
              {DISH_OPTIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`mini-tab ${potCooking && potDish === d.id ? 'active' : ''}`}
                  onClick={() => {
                    setPotDish(d.id)
                    onPlayNote(440)
                    showToast(`${josa(d.label, '을', '를')} 화로대 위에서 보글보글 끓이기 시작합니다!`)
                  }}
                >
                  {d.label}
                </button>
              ))}
            </div>
            {potCooking && (
              <button type="button" className="act-btn" onClick={togglePotCooking}>
                <span>캠핑 냄비 내리기</span>
                <UtensilsCrossed size={14} />
              </button>
            )}
            <button type="button" className="act-btn" onClick={() => onPackGear('firepit')}>
              <span>화로대 가방에 수납하기</span>
              <span>🎒</span>
            </button>
          </div>
        </aside>
      )}

      {/* Marshmallow Roasting */}
      {activeActivity === 'marshmallow' && (
        <aside className="activity-card glass-strong" aria-label="마시멜로 굽기">
          <div className="activity-header">
            <div className="activity-title">
              <Flame size={17} color="#f09246" />
              <span>마시멜로 굽기</span>
            </div>
            <button
              type="button"
              className="close-btn"
              onClick={() => {
                setRoastingHeld(false)
                setActiveActivity('fire_gaze')
              }}
              aria-label="닫기"
            >
              <X size={15} />
            </button>
          </div>
          <p className="activity-desc">
            버튼을 꾹 눌러 황금 구간에서 떼어보세요. 1인칭 시점에서는 꼬치 마시멜로가 노릇해지는 모습을 가까이 볼 수 있어요.
          </p>
          <div className="meter-track">
            <div className="meter-sweet-zone" title="골든 브라운 구간" />
            <div className="meter-fill" style={{ width: `${marshmallowRoast}%` }} />
          </div>
          <div className="activity-actions">
            <button
              type="button"
              className="act-btn primary"
              onPointerDown={() => setRoastingHeld(true)}
              onPointerUp={finishMarshmallow}
              onPointerLeave={() => roastingHeld && finishMarshmallow()}
            >
              <span>{roastingHeld ? '노릇노릇 굽는 중… 떼면 완성!' : '꾹 눌러서 불에 가까이 대기'}</span>
            </button>
          </div>
        </aside>
      )}

      {/* Pour-Over Drip Coffee Barista */}
      {activeActivity === 'coffee' && (
        <aside className="activity-card glass-strong" aria-label="핸드드립 커피">
          <div className="activity-header">
            <div className="activity-title">
              <Coffee size={17} color="#d9a16c" />
              <span>캠핑 핸드드립 바리스타</span>
            </div>
            <button
              type="button"
              className="close-btn"
              onClick={() => {
                setPouringHeld(false)
                setActiveActivity(null)
              }}
              aria-label="닫기"
            >
              <X size={15} />
            </button>
          </div>

          <div className="sub-label">원두 / 티 선택</div>
          <div className="mini-tab-row">
            {COFFEE_OPTIONS.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`mini-tab ${coffeeBlend === b.id ? 'active' : ''}`}
                onClick={() => setCoffeeBlend(b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>

          <p className="activity-desc">
            {COFFEE_OPTIONS.find((b) => b.id === coffeeBlend)?.aroma}
            {coffeeReady ? ' · 추출 완료!' : ' · 천천히 물을 부어 내려보세요.'}
          </p>
          <div className="meter-track">
            <div className="meter-fill coffee" style={{ width: `${coffeeBrewProgress}%` }} />
          </div>
          <div className="activity-actions">
            <button
              type="button"
              className="act-btn primary"
              onPointerDown={() => {
                if (coffeeBrewProgress >= 100) {
                  setCoffeeBrewProgress(0)
                  setCoffeeReady(false)
                }
                setPouringHeld(true)
              }}
              onPointerUp={() => setPouringHeld(false)}
              onPointerLeave={() => setPouringHeld(false)}
            >
              <Coffee size={15} />
              <span>
                {pouringHeld
                  ? `천천히 추출 중 (${Math.round(coffeeBrewProgress)}%)`
                  : coffeeReady
                    ? '새로 한 잔 더 내리기'
                    : '꾹 눌러서 뜨거운 물 붓기'}
              </span>
            </button>
            <button type="button" className="act-btn" onClick={() => onPackGear('table')}>
              <span>커피 테이블 수납하기</span>
              <span>🎒</span>
            </button>
          </div>
        </aside>
      )}

      {/* Interactive Constellation Discovery & Stargazing */}
      {activeActivity === 'stargaze' && (
        <aside className="activity-card glass-strong" id="activity-stargaze" aria-label="별자리 탐색 도감">
          <div className="activity-header">
            <div className="activity-title">
              <Sparkles size={17} color="#9bc7ff" />
              <span>
                별자리 도감 ({discoveredConstellations.length}/{CONSTELLATIONS.length})
              </span>
            </div>
            <button
              type="button"
              className="close-btn"
              onClick={() => setActiveActivity(null)}
              aria-label="닫기"
            >
              <X size={15} />
            </button>
          </div>

          <div className="constellation-grid">
            {CONSTELLATIONS.map((c) => {
              const found = discoveredConstellations.includes(c.id)
              const active = selectedConst.id === c.id
              return (
                <button
                  key={c.id}
                  id={`btn-const-${c.id}`}
                  type="button"
                  className={`const-chip ${found ? 'found' : ''} ${active ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedConstId(c.id)
                    if (hour > 5 && hour < 20) setHour(22.8)
                    onAimSky(c.lookYaw, c.lookPitch)
                    discoverConstellation(c.id, c.name)
                    onPlayNote(found ? 659.25 : 880)
                  }}
                >
                  <span>{found ? '⭐' : '✦'}</span>
                  <span>{c.name}</span>
                </button>
              )
            })}
          </div>

          <div className="visitor-reply-box">
            <strong>
              {selectedConst.name} ({selectedConst.latin})
            </strong>
            <div style={{ marginTop: 4 }}>{selectedConst.story}</div>
          </div>

          <div className="journal-input-row" style={{ marginBottom: 8 }}>
            <input
              type="text"
              className="journal-input"
              placeholder="별빛 아래 한 줄 소원..."
              value={wishText}
              onChange={(e) => setWishText(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="act-btn primary"
            onClick={() => {
              const note = wishText.trim() || `${josa(selectedConst.name, '이', '가')} 반짝이는 밤하늘을 오래 바라보았다.`
              addJournalEntry({
                biomeId,
                biomeName: BiomeRegistry.get(biomeId).name,
                hour,
                weather,
                note: `✨ ${note}`,
              })
              setWishText('')
            }}
          >
            <span>별밤 기록 남기기</span>
          </button>
        </aside>
      )}

      {/* v2.2 Deep Animal Companion Card: Autonomous Roaming, 3D Snack Toss, Petting, Context Chat, Behavior & Keepsake */}
      {activeActivity === 'visitor' && (
        <aside className="activity-card glass-strong" id="activity-visitor" aria-label="동물 친구 교감">
          <div className="activity-header" style={{ marginBottom: 8 }}>
            <div className="activity-title">
              <span style={{ fontSize: 20 }}>{currentVisitor.emoji}</span>
              <div>
                <div>
                  {currentVisitor.name} · {currentVisitor.species}
                </div>
                <div className="animal-live-status">{animalStatusLabel}</div>
              </div>
            </div>
            <button
              type="button"
              className="close-btn"
              onClick={() => {
                setAnimalFocusMode(false)
                setActiveActivity(null)
              }}
              aria-label="닫기"
            >
              <X size={15} />
            </button>
          </div>

          {/* Friendship Bond Gauge */}
          <div className="bond-box">
            <div className="bond-top">
              <span>
                💛 친밀도 Lv.{bondLevel} · {bondTitle}
              </span>
              <span className="bond-pts">{bondPoints}/100</span>
            </div>
            <div className="bond-bar-track">
              <div className="bond-bar-fill" style={{ width: `${bondPoints}%` }} />
            </div>
          </div>

          {/* Speech Bubble */}
          <div className="visitor-reply-box" id="visitor-dialogue-box">
            {visitorReply ?? (
              <>
                “{currentVisitor.greetings[0]}”
                <br />
                “{currentVisitor.greetings[1]}”
              </>
            )}
          </div>

          {/* Animal Close-Up Focus Camera */}
          <button
            id="btn-animal-focus"
            type="button"
            className={`act-btn ${animalFocusMode ? 'primary' : ''}`}
            style={{ marginBottom: 10 }}
            onClick={() => setAnimalFocusMode(!animalFocusMode)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Focus size={14} />
              {animalFocusMode ? `${currentVisitor.name} 가까이 보기 중 (해제)` : `${currentVisitor.name} 가까이 보기`}
            </span>
          </button>

          {/* 3D Snack Tossing Section */}
          <div className="sub-label">🍽️ 3D 간식 던져주기 (달려가서 먹고 반응해요!)</div>
          <div className="snack-grid">
            {currentVisitor.snackOptions.map((snackId) => {
              const snack = SNACK_CATALOG[snackId]
              const isFav = snackId === currentVisitor.favoriteSnack
              return (
                <button
                  key={snackId}
                  id={`btn-snack-${snackId}`}
                  type="button"
                  className="snack-btn"
                  title={snack.desc}
                  onClick={() => {
                    onFeedAnimal(snackId)
                    setReplyState({
                      biomeId,
                      text: isFav
                        ? `“${currentVisitor.favoriteReply}”`
                        : `“${currentVisitor.likedReply}”`,
                    })
                  }}
                >
                  <span className="snack-emoji">{snack.emoji}</span>
                  <span className="snack-name">{snack.name}</span>
                  {isFav && bondLevel >= 2 && <span className="snack-fav-tag">★ 최애</span>}
                </button>
              )
            })}
          </div>

          {/* Petting + Multi-Topic Context Dialogue */}
          <div className="activity-actions" style={{ marginTop: 10 }}>
            <button
              id="btn-pet-animal"
              type="button"
              className="act-btn primary"
              onClick={() => {
                const res = onPetAnimal()
                if (res) {
                  setReplyState({ biomeId, text: `“${res.reply}”` })
                }
              }}
            >
              <Heart size={15} />
              <span>따뜻하게 쓰다듬어 주기 (+8)</span>
            </button>

            <div className="sub-label" style={{ marginTop: 4 }}>
              <MessageCircle size={11} style={{ display: 'inline', marginRight: 4 }} />
              날씨·시간·불꽃에 반응하는 대화 주제
            </div>
            <div className="mini-tab-row" style={{ marginBottom: 4 }}>
              {DIALOGUE_TOPICS.map((t) => (
                <button
                  key={t.id}
                  id={`btn-talk-${t.id}`}
                  type="button"
                  className="mini-tab"
                  onClick={() => {
                    onCelebrateVisitor()
                    const line = generateVisitorDialogue({
                      biomeId,
                      topic: t.id,
                      weather,
                      hour,
                      fireColorMode,
                      bondLevel,
                      wearingRaincoat,
                      snowmanBuilt,
                    })
                    setReplyState({ biomeId, text: `“${line}”` })
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Companion Behavior Mode Switcher */}
            <div className="sub-label" style={{ marginTop: 2 }}>
              <Footprints size={11} style={{ display: 'inline', marginRight: 4 }} />
              {currentVisitor.name}의 행동
            </div>
            <div className="mini-tab-row" style={{ marginBottom: 4 }}>
              {BEHAVIOR_OPTIONS.map((b) => (
                <button
                  key={b.id}
                  id={`btn-animal-mode-${b.id}`}
                  type="button"
                  className={`mini-tab ${animalBehavior === b.id ? 'active' : ''}`}
                  onClick={() => onSetAnimalBehavior(b.id)}
                >
                  {b.label}
                </button>
              ))}
            </div>

            {/* Lv.3+ Keepsake Gift */}
            {bondLevel >= 3 && !giftClaimed ? (
              <button
                id="btn-claim-gift"
                type="button"
                className="act-btn primary"
                onClick={() => {
                  const ok = claimAnimalGift(
                    biomeId,
                    currentVisitor.keepsake.name,
                    currentVisitor.keepsake.emoji
                  )
                  if (ok) {
                    onBondLevelUpSound()
                    onCelebrateVisitor()
                    setReplyState({
                      biomeId,
                      text: `“우리 소중한 우정의 증표야! ${currentVisitor.keepsake.emoji} [${currentVisitor.keepsake.name}] — ${currentVisitor.keepsake.story}”`,
                    })
                    addJournalEntry({
                      biomeId,
                      biomeName: BiomeRegistry.get(biomeId).name,
                      hour,
                      weather,
                      note: `${currentVisitor.keepsake.emoji} ${currentVisitor.name}에게 [${currentVisitor.keepsake.name}] 선물을 받았다!`,
                    })
                  }
                }}
              >
                <Gift size={15} />
                <span>
                  {currentVisitor.keepsake.emoji} {currentVisitor.keepsake.name} 선물 받기!
                </span>
              </button>
            ) : (
              <div className="keepsake-hint">
                {giftClaimed
                  ? `${currentVisitor.keepsake.emoji} 보답 선물 [${currentVisitor.keepsake.name}] 보관 중`
                  : `🎁 친밀도 Lv.3 달성 시 ${currentVisitor.name}의 특별한 보답 선물이 열립니다`}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Camper Wardrobe / Live 3D Outfit Customization */}
      {activeActivity === 'wardrobe' && (
        <WardrobePanel
          onClose={() => setActiveActivity(null)}
          onPlayChime={() => onPlayNote(659.25)}
        />
      )}
    </>
  )
}
