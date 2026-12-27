import { Coffee, Flame, Sparkles, UtensilsCrossed, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { useGameStore } from '../store/gameStore'

interface ActivityPanelProps {
  onInteract: () => void
}

export function ActivityPanel({ onInteract }: ActivityPanelProps) {
  const nearby = useGameStore((s) => s.nearbyInteraction)
  const activeActivity = useGameStore((s) => s.activeActivity)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const fireLevel = useGameStore((s) => s.fireLevel)
  const potCooking = useGameStore((s) => s.potCooking)
  const marshmallowRoast = useGameStore((s) => s.marshmallowRoast)
  const coffeeBrewProgress = useGameStore((s) => s.coffeeBrewProgress)
  const coffeeReady = useGameStore((s) => s.coffeeReady)
  const biomeId = useGameStore((s) => s.biomeId)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)

  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const stokeFire = useGameStore((s) => s.stokeFire)
  const togglePotCooking = useGameStore((s) => s.togglePotCooking)
  const setMarshmallowRoast = useGameStore((s) => s.setMarshmallowRoast)
  const setCoffeeBrewProgress = useGameStore((s) => s.setCoffeeBrewProgress)
  const setCoffeeReady = useGameStore((s) => s.setCoffeeReady)
  const standUp = useGameStore((s) => s.standUp)
  const showToast = useGameStore((s) => s.showToast)
  const addJournalEntry = useGameStore((s) => s.addJournalEntry)

  const [roastingHeld, setRoastingHeld] = useState(false)
  const [pouringHeld, setPouringHeld] = useState(false)
  const [wishText, setWishText] = useState('')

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
        showToast('향긋한 핸드드립 커피가 완성되었습니다! 머그컵에서 김이 모락모락 올라와요')
      }
    }, 50)
    return () => window.clearInterval(id)
  }, [pouringHeld, activeActivity, setCoffeeBrewProgress, setCoffeeReady, showToast])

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
      {/* Seated quick exit bar */}
      {cameraMode === 'seated' && !activeActivity && (
        <div className="seated-bar glass-panel">
          <span>의자에 앉아 쉬는 중 · 드래그로 풍경 감상</span>
          <button
            type="button"
            className="dock-action-btn primary"
            style={{ height: 28, padding: '0 10px' }}
            onClick={() => setActiveActivity('fire_gaze')}
          >
            불멍
          </button>
          <button
            type="button"
            className="dock-action-btn"
            style={{ height: 28, padding: '0 10px' }}
            onClick={standUp}
          >
            일어나기
          </button>
        </div>
      )}

      {/* Diegetic World Interaction Prompt */}
      {nearby && !activeActivity && cameraMode !== 'seated' && (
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

      {/* Firepit & Campfire Activity Panel */}
      {activeActivity === 'fire_gaze' && (
        <aside className="activity-card glass-strong" aria-label="화로대 불멍 및 요리">
          <div className="activity-header">
            <div className="activity-title">
              <Flame size={17} color="#f09246" />
              <span>화로대 · 불멍</span>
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
          <p className="activity-desc">
            타닥타닥 타오르는 장작불을 바라보며 쉬어가세요. 현재 화력: <strong>{fireLevel}단계</strong>
          </p>
          <div className="activity-actions">
            <button type="button" className="act-btn" onClick={stokeFire}>
              <span>장작 넣기 / 화력 조절</span>
              <span>{fireLevel === 3 ? '활활 🔥' : fireLevel === 2 ? '따뜻함' : '잔불'}</span>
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
            <button type="button" className="act-btn" onClick={togglePotCooking}>
              <span>{potCooking ? '캠핑 냄비 내리기' : '삼각대 & 캠핑 냄비 걸기'}</span>
              <UtensilsCrossed size={14} />
            </button>
          </div>
        </aside>
      )}

      {/* Marshmallow Roasting Cozy Mini-Interaction */}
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
            아래 버튼을 꾹 눌러 황금 구간에서 떼어보세요. 타도 실패 없이 유쾌한 캠핑 간식이 됩니다.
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

      {/* Pour-Over Drip Coffee Interaction */}
      {activeActivity === 'coffee' && (
        <aside className="activity-card glass-strong" aria-label="핸드드립 커피">
          <div className="activity-header">
            <div className="activity-title">
              <Coffee size={17} color="#d9a16c" />
              <span>캠핑 핸드드립 커피</span>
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
          <p className="activity-desc">
            {coffeeReady
              ? '테이블 위 머그컵에 따뜻한 커피가 준비되었습니다. 자연을 보며 한 모금 즐겨보세요.'
              : '주전자 물을 천천히 부어 캠핑 감성 드립 커피를 내려보세요.'}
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

      {/* Stargazing Activity Panel */}
      {activeActivity === 'stargaze' && (
        <aside className="activity-card glass-strong" aria-label="별자리 관측">
          <div className="activity-header">
            <div className="activity-title">
              <Sparkles size={17} color="#9bc7ff" />
              <span>별자리 & 은하수 관측</span>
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
          <p className="activity-desc">
            밤하늘의 별자리 선과 가끔 스쳐 지나가는 유성우를 감상하며 작은 소원을 캠핑 일지에 남겨보세요.
          </p>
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
              const note = wishText.trim() || '별똥별이 흐르는 밤하늘을 오래 바라보았다.'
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
    </>
  )
}
