import {
  Armchair,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Flame,
  Guitar,
  Lamp,
  Lock,
  Music,
  RotateCw,
  Sparkles,
  Telescope,
  Tent,
  Trash2,
  TreePalm,
  Umbrella,
  X,
} from 'lucide-react'
import { GEAR_BY_ID, GEAR_CATALOG, type GearId } from '../config/gearCatalog'
import { levelForWarmth } from '../game/levels'
import { guideStep } from '../game/firstCamp'
import { useGameStore } from '../store/gameStore'
import { useProgressStore } from '../store/progressStore'

interface GearDockProps {
  onQuickSetup: () => void
  onConfirmPlacement: () => void
}

function GearIcon({ id }: { id: GearId }) {
  switch (id) {
    case 'tent':
      return <Tent size={19} />
    case 'firepit':
      return <Flame size={19} />
    case 'chair':
      return <Armchair size={19} />
    case 'table':
      return <Coffee size={19} />
    case 'lantern':
      return <Lamp size={19} />
    case 'tarp':
      return <Umbrella size={19} />
    case 'garland':
      return <Music size={19} />
    case 'guitar':
      return <Guitar size={19} />
    case 'telescope':
      return <Telescope size={19} />
    case 'hammock':
      return <TreePalm size={19} />
  }
}

export function GearDock({ onQuickSetup, onConfirmPlacement }: GearDockProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const biomeGearMap = useGameStore((s) => s.biomeGearMap)
  const selectedGearToPlace = useGameStore((s) => s.selectedGearToPlace)
  const dockCollapsed = useGameStore((s) => s.dockCollapsed)
  const activeActivity = useGameStore((s) => s.activeActivity)

  const selectGearToPlace = useGameStore((s) => s.selectGearToPlace)
  const rotatePlacement = useGameStore((s) => s.rotatePlacement)
  const clearCurrentBiomeGear = useGameStore((s) => s.clearCurrentBiomeGear)
  const toggleDockCollapsed = useGameStore((s) => s.toggleDockCollapsed)

  const level = useProgressStore((s) => levelForWarmth(s.warmth).level)
  const pitching = useProgressStore((s) => guideStep(s.guide)?.id === 'pitch')
  const showToast = useGameStore((s) => s.showToast)

  const placed = biomeGearMap[biomeId] ?? []

  return (
    <div
      className={`gear-dock-wrap ${activeActivity ? 'hide-mobile-when-active' : ''}`}
      aria-label="캠핑 장비 언패킹 독"
    >
      {selectedGearToPlace && (
        <div className="placement-banner glass-strong" id="placement-banner">
          <span className="placement-banner-text">
            <strong className="hide-xs">{GEAR_BY_ID[selectedGearToPlace].name}</strong>
            <strong className="show-xs">{GEAR_BY_ID[selectedGearToPlace].shortName}</strong>
            <span className="hide-xs"> 위치 지정</span>
          </span>
          <button
            id="btn-confirm-place"
            type="button"
            className="dock-action-btn confirm"
            style={{ height: 34, padding: '0 12px' }}
            onClick={onConfirmPlacement}
            title="선택한 위치에 펼치기"
          >
            <Check size={15} />
            <span>여기 펼치기</span>
          </button>
          <button
            id="btn-rotate-place"
            type="button"
            className="dock-action-btn"
            style={{ height: 34, padding: '0 10px' }}
            onClick={() => rotatePlacement()}
            title="회전 (R 또는 휠)"
          >
            <RotateCw size={14} />
            <span>회전</span>
          </button>
          <button
            id="btn-cancel-place"
            type="button"
            className="close-btn"
            style={{ width: 32, height: 32, flexShrink: 0 }}
            onClick={() => selectGearToPlace(null)}
            aria-label="설치 취소"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {dockCollapsed ? (
        <button
          id="btn-expand-dock"
          type="button"
          className="pill-btn glass-panel"
          onClick={toggleDockCollapsed}
        >
          <ChevronUp size={15} />
          <span>장비 가방 열기 ({placed.length})</span>
        </button>
      ) : (
        <div className="gear-dock glass-panel">
          <div className="gear-dock-slots">
          {GEAR_CATALOG.map((gear) => {
            const count = placed.filter((p) => p.itemId === gear.id).length
            const isMaxed = count >= gear.maxCount
            const locked = level < gear.unlockLevel
            const isSelected = selectedGearToPlace === gear.id

            return (
              <button
                key={gear.id}
                id={`gear-slot-${gear.id}`}
                type="button"
                className={`gear-slot ${isSelected ? 'selected' : ''} ${isMaxed ? 'maxed' : ''} ${locked ? 'locked' : ''}`}
                onClick={() =>
                  locked
                    ? showToast(`🔒 ${gear.name}은(는) 캠퍼 Lv.${gear.unlockLevel}에 열려요`)
                    : selectGearToPlace(gear.id)
                }
                title={`${gear.name} — ${gear.description}`}
              >
                <span className="gear-slot-key">{gear.hotkey}</span>
                <span className="gear-slot-count">
                  {locked ? `Lv.${gear.unlockLevel}` : `${count}/${gear.maxCount}`}
                </span>
                {locked ? <Lock size={17} /> : <GearIcon id={gear.id} />}
                <span className="gear-slot-name">{gear.shortName}</span>
              </button>
            )
          })}

          </div>
          <div className={`gear-dock-tools ${placed.length === 0 ? 'fresh' : ''}`}>

          <button
            id="btn-quick-setup"
            type="button"
            className={`dock-action-btn primary ${pitching ? 'invited' : ''}`}
            onClick={onQuickSetup}
            title="추천 감성 캠핑 세팅을 한 번에 펼칩니다"
            aria-label="추천 세팅"
          >
            <Sparkles size={15} />
            <span>추천 세팅</span>
          </button>

          {placed.length > 0 && (
            <button
              id="btn-clear-gear"
              type="button"
              className="dock-action-btn"
              onClick={clearCurrentBiomeGear}
              title="현재 캠핑장 장비 모두 정리"
              aria-label="장비 정리"
            >
              <Trash2 size={15} />
            </button>
          )}

          <button
            id="btn-collapse-dock"
            type="button"
            className="dock-action-btn"
            onClick={toggleDockCollapsed}
            title="장비 가방 접기"
            aria-label="장비 가방 접기"
          >
            <ChevronDown size={15} />
          </button>
          </div>
        </div>
      )}
    </div>
  )
}
