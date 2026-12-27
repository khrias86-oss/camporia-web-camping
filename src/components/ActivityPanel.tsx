import {
  Coffee,
  Eye,
  Flame,
  Focus,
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
import { VISITOR_BY_BIOME } from '../engine/BiomeVisitorSystem'
import {
  useGameStore,
  type CoffeeBlendType,
  type FireColorMode,
  type PotDishType,
} from '../store/gameStore'
import { BiomeMiniGames } from './BiomeMiniGames'

interface ActivityPanelProps {
  onInteract: () => void
  onCelebrateVisitor: () => void
  onPlayNote: (freq: number) => void
  onFireWhoosh: () => void
  onAimSky: (yaw: number, pitch: number) => void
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

export function ActivityPanel({
  onInteract,
  onCelebrateVisitor,
  onPlayNote,
  onFireWhoosh,
  onAimSky,
}: ActivityPanelProps) {
  const nearby = useGameStore((s) => s.nearbyInteraction)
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
  const biomeId = useGameStore((s) => s.biomeId)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)

  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const setPerspective = useGameStore((s) => s.setPerspective)
  const setHour = useGameStore((s) => s.setHour)
  const stokeFire = useGameStore((s) => s.stokeFire)
  const throwFirePowder = useGameStore((s) => s.throwFirePowder)
  const setFireFocusMode = useGameStore((s) => s.setFireFocusMode)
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
  const [visitorReply, setVisitorReply] = useState<string | null>(null)
  const [selectedConstId, setSelectedConstId] = useState<string>(CONSTELLATIONS[0].id)

  const currentVisitor = VISITOR_BY_BIOME[biomeId] ?? VISITOR_BY_BIOME.mountain
  const selectedConst = CONSTELLATIONS.find((c) => c.id === selectedConstId) ?? CONSTELLATIONS[0]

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
        showToast(`☕ ${blendInfo?.label ?? '핸드드립'} 완성! 1인칭 시점에서는 머그컵을 손에 들고 감상할 수 있어요`)
      }
    }, 50)
    return () => window.clearInterval(id)
  }, [pouringHeld, activeActivity, setCoffeeBrewProgress, setCoffeeReady, showToast, onPlayNote])

  const finishMarshmallow = () => {
    setRoastingHeld(false)
    const val = useGameStore.getState().marshmallowRoast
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
      {hoveredGear && !activeActivity && (
        <div className="hover-gear-badge glass-panel">
          <span>클릭 · {hoveredGear.label}</span>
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

      {/* Diegetic World Interaction Prompt */}
      {nearby && !activeActivity && cameraMode !== 'seated' && cameraMode !== 'tent_rest' && (
        <button
          id="btn-interact-nearby"
          type="button"
          className="interaction-prompt glass-strong"
          onClick={onInteract}
        >
          <span className="key-cap">E</span>
          <span>{nearby.label}</span>
        </button>
      )}

      {/* Biome-Specific Cozy Mini-Games */}
      {activeActivity === 'biome_game' && <BiomeMiniGames onPlayNote={onPlayNote} />}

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
                    showToast(`${d.label}을(를) 화로대 위에서 보글보글 끓이기 시작합니다!`)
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
              const note = wishText.trim() || `${selectedConst.name}이(가) 반짝이는 밤하늘을 오래 바라보았다.`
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

      {/* Serendipitous Biome Animal Visitor Dialogue Card */}
      {activeActivity === 'visitor' && (
        <aside className="activity-card glass-strong" id="activity-visitor" aria-label="동물 친구 대화">
          <div className="activity-header">
            <div className="activity-title">
              <span style={{ fontSize: 19 }}>{currentVisitor.emoji}</span>
              <span>
                {currentVisitor.name} · {currentVisitor.species}
              </span>
            </div>
            <button
              type="button"
              className="close-btn"
              onClick={() => {
                setVisitorReply(null)
                setActiveActivity(null)
              }}
              aria-label="닫기"
            >
              <X size={15} />
            </button>
          </div>
          <div className="visitor-reply-box">
            {visitorReply ?? (
              <>
                “{currentVisitor.greetings[0]}”
                <br />
                “{currentVisitor.greetings[1]}”
              </>
            )}
          </div>
          <div className="activity-actions">
            <button
              type="button"
              className="act-btn primary"
              onClick={() => {
                onCelebrateVisitor()
                setVisitorReply(`“${currentVisitor.treatReply}”`)
              }}
            >
              <Heart size={15} />
              <span>{currentVisitor.treatLabel}</span>
            </button>
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                onCelebrateVisitor()
                setVisitorReply(`“${currentVisitor.chatReply}”`)
              }}
            >
              <span>조금 더 이야기 나누기</span>
              <MessageCircle size={14} />
            </button>
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                addJournalEntry({
                  biomeId,
                  biomeName: BiomeRegistry.get(biomeId).name,
                  hour,
                  weather,
                  note: currentVisitor.journalMemory,
                })
              }}
            >
              <span>이 만남을 캠핑 일지에 기록</span>
              <Sparkles size={14} />
            </button>
          </div>
        </aside>
      )}
    </>
  )
}
