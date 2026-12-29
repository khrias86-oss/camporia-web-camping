import {
  BookOpen,
  Camera,
  CloudFog,
  CloudRain,
  Eye,
  Gamepad2,
  Hourglass,
  MapPin,
  Moon,
  MoreHorizontal,
  Settings,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { VISITOR_BY_BIOME } from '../engine/BiomeVisitorSystem'
import { getAnimalBondLevel, useGameStore } from '../store/gameStore'

interface TopBarProps {
  onToggleZenMode: () => void
  onOpenVisitor: () => void
}

function formatHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24)
  const m = Math.floor((hour - Math.floor(hour)) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function blurClick(fn: () => void) {
  return (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur()
    fn()
  }
}

export function TopBar({ onToggleZenMode, onOpenVisitor }: TopBarProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const seatedPerspective = useGameStore((s) => s.seatedPerspective)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)
  const audioMuted = useGameStore((s) => s.audioMuted)
  const activeActivity = useGameStore((s) => s.activeActivity)
  const animalBonds = useGameStore((s) => s.animalBonds)

  const setPerspective = useGameStore((s) => s.setPerspective)
  const setCameraMode = useGameStore((s) => s.setCameraMode)
  const setHour = useGameStore((s) => s.setHour)
  const setWeather = useGameStore((s) => s.setWeather)
  const setActiveModal = useGameStore((s) => s.setActiveModal)
  const setActiveActivity = useGameStore((s) => s.setActiveActivity)

  const [mobileSheet, setMobileSheet] = useState<null | 'time' | 'menu'>(null)

  const biome = BiomeRegistry.get(biomeId)
  const visitor = VISITOR_BY_BIOME[biomeId] ?? VISITOR_BY_BIOME.mountain
  const bondLevel = getAnimalBondLevel(animalBonds[biomeId] ?? 0)
  const isFirstPerson =
    cameraMode === 'first_person' ||
    cameraMode === 'tent_rest' ||
    (cameraMode === 'seated' && seatedPerspective === 'first_person')

  const weatherIcon =
    weather === 'rain' ? (
      <CloudRain size={15} />
    ) : weather === 'snow' ? (
      <Snowflake size={15} />
    ) : weather === 'mist' ? (
      <CloudFog size={15} />
    ) : hour >= 20 || hour < 5 ? (
      <Moon size={15} />
    ) : hour >= 16.5 ? (
      <Sunset size={15} />
    ) : (
      <Sun size={15} />
    )

  return (
    <>
      {/* Desktop Single-Row TopBar (> 768px) */}
      <header className="hud-topbar desktop-topbar" aria-label="상단 캠핑 컨트롤">
        <div className="hud-group">
          <button
            id="btn-open-maps"
            type="button"
            className="pill-btn glass-panel"
            onClick={blurClick(() => setActiveModal('maps'))}
            title="캠핑장 변경"
          >
            <span className="biome-pill-dot" style={{ background: biome.accentColor }} />
            <MapPin size={15} />
            <span className="biome-btn-text">{biome.name}</span>
          </button>

          <div className="time-weather-bar glass-panel" aria-label="시간 및 날씨 조절">
            <span className="time-label">{formatHour(hour)}</span>
            <input
              id="time-slider"
              type="range"
              className="time-slider"
              min={0}
              max={23.95}
              step={0.1}
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              aria-label="시간대 조절"
            />
            <button
              type="button"
              className={`mini-seg-btn ${hour >= 5 && hour < 9 ? 'active' : ''}`}
              onClick={blurClick(() => setHour(6.0))}
              title="새벽"
            >
              <Sunrise size={15} />
            </button>
            <button
              type="button"
              className={`mini-seg-btn ${hour >= 9 && hour < 16.5 ? 'active' : ''}`}
              onClick={blurClick(() => setHour(13.0))}
              title="낮"
            >
              <Sun size={15} />
            </button>
            <button
              type="button"
              className={`mini-seg-btn ${hour >= 16.5 && hour < 20 ? 'active' : ''}`}
              onClick={blurClick(() => setHour(18.0))}
              title="노을"
            >
              <Sunset size={15} />
            </button>
            <button
              type="button"
              className={`mini-seg-btn ${hour >= 20 || hour < 5 ? 'active' : ''}`}
              onClick={blurClick(() => setHour(22.5))}
              title="별밤"
            >
              <Moon size={15} />
            </button>

            <span className="divider-v" />

            <button
              id="btn-weather-clear"
              type="button"
              className={`mini-seg-btn ${weather === 'clear' ? 'active' : ''}`}
              onClick={blurClick(() => setWeather('clear'))}
              title="맑음"
            >
              <Sun size={15} />
            </button>
            <button
              id="btn-weather-rain"
              type="button"
              className={`mini-seg-btn ${weather === 'rain' ? 'active' : ''}`}
              onClick={blurClick(() => setWeather('rain'))}
              title="우중 캠핑 (비)"
            >
              <CloudRain size={15} />
            </button>
            <button
              id="btn-weather-mist"
              type="button"
              className={`mini-seg-btn ${weather === 'mist' ? 'active' : ''}`}
              onClick={blurClick(() => setWeather('mist'))}
              title="물안개"
            >
              <CloudFog size={15} />
            </button>
            <button
              id="btn-weather-snow"
              type="button"
              className={`mini-seg-btn ${weather === 'snow' ? 'active' : ''}`}
              onClick={blurClick(() => setWeather('snow'))}
              title="설경 캠핑 (함박눈)"
            >
              <Snowflake size={15} />
            </button>
          </div>
        </div>

        <div className="hud-group">
          <div
            className="perspective-switch glass-panel"
            role="group"
            aria-label="시점 전환 (단축키 V)"
            title="1인칭 / 3인칭 시점 전환 (V)"
          >
            <button
              id="btn-cam-3p"
              type="button"
              className={`persp-seg ${!isFirstPerson ? 'active' : ''}`}
              onClick={blurClick(() => setPerspective('third_person'))}
            >
              <User size={14} />
              <span>3인칭</span>
            </button>
            <button
              id="btn-cam-1p"
              type="button"
              className={`persp-seg ${isFirstPerson ? 'active' : ''}`}
              onClick={blurClick(() => setPerspective('first_person'))}
            >
              <Eye size={14} />
              <span>1인칭</span>
            </button>
          </div>

          <button
            id="btn-open-visitor"
            type="button"
            className={`pill-btn glass-panel ${activeActivity === 'visitor' ? 'active' : ''}`}
            onClick={blurClick(() => {
              if (activeActivity === 'visitor') {
                setActiveActivity(null)
              } else {
                onOpenVisitor()
              }
            })}
            title={`${visitor.name} (${visitor.species})와 간식·대화·산책 교감`}
          >
            <span>{visitor.emoji}</span>
            <span>{visitor.name}</span>
            <span className="bond-mini-badge">Lv.{bondLevel}</span>
          </button>

          <button
            id="btn-biome-game"
            type="button"
            className={`pill-btn glass-panel ${activeActivity === 'biome_game' ? 'active' : ''}`}
            onClick={blurClick(() =>
              setActiveActivity(activeActivity === 'biome_game' ? null : 'biome_game')
            )}
            title="이 캠핑장의 소소한 힐링 놀이"
          >
            <Gamepad2 size={15} />
            <span>힐링 놀이</span>
          </button>

          <button
            id="btn-wardrobe"
            type="button"
            className={`pill-btn glass-panel ${activeActivity === 'wardrobe' ? 'active' : ''}`}
            onClick={blurClick(() =>
              setActiveActivity(activeActivity === 'wardrobe' ? null : 'wardrobe')
            )}
            title="캠퍼 복장 & 색상 커스터마이징"
          >
            <Shirt size={15} />
            <span>복장</span>
          </button>

          <button
            id="btn-stargaze"
            type="button"
            className={`pill-btn glass-panel ${activeActivity === 'stargaze' ? 'active' : ''}`}
            onClick={blurClick(() => {
              if (activeActivity === 'stargaze') {
                setActiveActivity(null)
              } else {
                if (hour > 5 && hour < 20) setHour(22.6)
                setActiveActivity('stargaze')
              }
            })}
            title="별자리 도감 & 은하수 관측"
          >
            <Sparkles size={15} />
            <span className="hide-xs">별자리</span>
          </button>

          <button
            id="btn-zen-mode"
            type="button"
            className="pill-btn glass-panel"
            onClick={blurClick(onToggleZenMode)}
            title="장시간 방치 힐링 & 집중 타이머 모드"
          >
            <Hourglass size={15} />
            <span className="hide-xs">방치 힐링</span>
          </button>

          <button
            id="btn-open-mixer"
            type="button"
            className="pill-btn pill-icon-only glass-panel"
            onClick={blurClick(() => setActiveModal('mixer'))}
            title="자연음 ASMR 믹서"
            aria-label="자연음 믹서"
          >
            {audioMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            id="btn-photo-mode"
            type="button"
            className="pill-btn pill-icon-only glass-panel"
            onClick={blurClick(() => setCameraMode('photo'))}
            title="포토 모드 (P)"
            aria-label="포토 모드"
          >
            <Camera size={16} />
          </button>

          <button
            id="btn-open-journal"
            type="button"
            className="pill-btn pill-icon-only glass-panel"
            onClick={blurClick(() => setActiveModal('journal'))}
            title="캠핑 일지 및 동물·별자리 도감"
            aria-label="캠핑 일지"
          >
            <BookOpen size={16} />
          </button>

          <button
            id="btn-open-settings"
            type="button"
            className="pill-btn pill-icon-only glass-panel"
            onClick={blurClick(() => setActiveModal('settings'))}
            title="설정 및 조작법"
            aria-label="설정"
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* Purpose-Built Single-Row Mobile TopBar (<= 768px) with 44px+ Thumb Popovers */}
      <header className="mobile-topbar" aria-label="모바일 상단 컨트롤">
        <div className="mobile-top-row">
          <button
            id="m-btn-maps"
            type="button"
            className="m-pill glass-panel"
            onClick={() => {
              setMobileSheet(null)
              setActiveModal('maps')
            }}
          >
            <span className="biome-pill-dot" style={{ background: biome.accentColor }} />
            <span className="m-biome-label">{biome.name.split(' ')[0]}</span>
          </button>

          <button
            id="m-btn-time"
            type="button"
            className={`m-pill glass-panel ${mobileSheet === 'time' ? 'active' : ''}`}
            onClick={() => setMobileSheet((s) => (s === 'time' ? null : 'time'))}
            aria-label="시간 및 날씨 설정"
          >
            {weatherIcon}
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatHour(hour)}</span>
          </button>

          <div className="mobile-top-spacer" />

          <button
            id="m-btn-cam"
            type="button"
            className="m-pill glass-panel"
            onClick={() => setPerspective(isFirstPerson ? 'third_person' : 'first_person')}
            aria-label="1인칭 3인칭 시점 전환"
          >
            {isFirstPerson ? <Eye size={15} /> : <User size={15} />}
            <span className="m-roomy">{isFirstPerson ? '1P' : '3P'}</span>
          </button>

          <button
            id="m-btn-visitor"
            type="button"
            className={`m-pill glass-panel ${activeActivity === 'visitor' ? 'active' : ''}`}
            onClick={() => {
              setMobileSheet(null)
              if (activeActivity === 'visitor') setActiveActivity(null)
              else onOpenVisitor()
            }}
            aria-label={`${visitor.name} 교감`}
          >
            <span>{visitor.emoji}</span>
            <span>{visitor.name}</span>
          </button>

          <button
            id="m-btn-game"
            type="button"
            className={`m-pill glass-panel ${activeActivity === 'biome_game' ? 'active' : ''}`}
            onClick={() => {
              setMobileSheet(null)
              setActiveActivity(activeActivity === 'biome_game' ? null : 'biome_game')
            }}
            aria-label="힐링 놀이"
          >
            <Gamepad2 size={17} />
            <span>놀이</span>
          </button>

          <button
            id="m-btn-more"
            type="button"
            className={`m-pill m-pill-icon glass-panel ${mobileSheet === 'menu' ? 'active' : ''}`}
            onClick={() => setMobileSheet((s) => (s === 'menu' ? null : 'menu'))}
            aria-label="더보기 메뉴"
          >
            {mobileSheet === 'menu' ? <X size={17} /> : <MoreHorizontal size={17} />}
          </button>
        </div>

        {/* Mobile Time & Weather Touch Drawer (44px+ comfortable thumb controls) */}
        {mobileSheet === 'time' && (
          <div className="mobile-popover glass-strong" id="mobile-time-sheet">
            <div className="mobile-pop-header">
              <span>시간대 · {formatHour(hour)}</span>
              <button type="button" className="close-btn" onClick={() => setMobileSheet(null)}>
                <X size={15} />
              </button>
            </div>
            <input
              type="range"
              className="mobile-fat-slider"
              min={0}
              max={23.95}
              step={0.1}
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              aria-label="모바일 시간 조절"
            />
            <div className="mobile-grid-4">
              <button
                type="button"
                className={`m-tile ${hour >= 5 && hour < 9 ? 'active' : ''}`}
                onClick={() => setHour(6.0)}
              >
                <Sunrise size={16} />
                <span>새벽</span>
              </button>
              <button
                type="button"
                className={`m-tile ${hour >= 9 && hour < 16.5 ? 'active' : ''}`}
                onClick={() => setHour(13.0)}
              >
                <Sun size={16} />
                <span>낮</span>
              </button>
              <button
                type="button"
                className={`m-tile ${hour >= 16.5 && hour < 20 ? 'active' : ''}`}
                onClick={() => setHour(18.0)}
              >
                <Sunset size={16} />
                <span>노을</span>
              </button>
              <button
                type="button"
                className={`m-tile ${hour >= 20 || hour < 5 ? 'active' : ''}`}
                onClick={() => setHour(22.5)}
              >
                <Moon size={16} />
                <span>별밤</span>
              </button>
            </div>
            <div className="sub-label" style={{ marginTop: 10 }}>
              날씨 선택
            </div>
            <div className="mobile-grid-4">
              <button
                type="button"
                className={`m-tile ${weather === 'clear' ? 'active' : ''}`}
                onClick={() => setWeather('clear')}
              >
                <Sun size={16} />
                <span>맑음</span>
              </button>
              <button
                type="button"
                className={`m-tile ${weather === 'rain' ? 'active' : ''}`}
                onClick={() => setWeather('rain')}
              >
                <CloudRain size={16} />
                <span>비</span>
              </button>
              <button
                type="button"
                className={`m-tile ${weather === 'mist' ? 'active' : ''}`}
                onClick={() => setWeather('mist')}
              >
                <CloudFog size={16} />
                <span>안개</span>
              </button>
              <button
                type="button"
                className={`m-tile ${weather === 'snow' ? 'active' : ''}`}
                onClick={() => setWeather('snow')}
              >
                <Snowflake size={16} />
                <span>함박눈</span>
              </button>
            </div>
          </div>
        )}

        {/* Mobile More-Menu Touch Drawer (big thumb tiles including Wardrobe!) */}
        {mobileSheet === 'menu' && (
          <div className="mobile-popover glass-strong" id="mobile-menu-sheet">
            <div className="mobile-grid-3">
              <button
                id="m-btn-wardrobe"
                type="button"
                className={`m-tile ${activeActivity === 'wardrobe' ? 'active' : ''}`}
                onClick={() => {
                  setMobileSheet(null)
                  setActiveActivity(activeActivity === 'wardrobe' ? null : 'wardrobe')
                }}
              >
                <Shirt size={18} />
                <span>복장 꾸미기</span>
              </button>
              <button
                type="button"
                className={`m-tile ${activeActivity === 'stargaze' ? 'active' : ''}`}
                onClick={() => {
                  setMobileSheet(null)
                  if (hour > 5 && hour < 20) setHour(22.6)
                  setActiveActivity('stargaze')
                }}
              >
                <Sparkles size={18} />
                <span>별자리</span>
              </button>
              <button
                type="button"
                className="m-tile"
                onClick={() => {
                  setMobileSheet(null)
                  onToggleZenMode()
                }}
              >
                <Hourglass size={18} />
                <span>방치 힐링</span>
              </button>
              <button
                type="button"
                className="m-tile"
                onClick={() => {
                  setMobileSheet(null)
                  setActiveModal('mixer')
                }}
              >
                {audioMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                <span>자연음 믹서</span>
              </button>
              <button
                type="button"
                className="m-tile"
                onClick={() => {
                  setMobileSheet(null)
                  setCameraMode('photo')
                }}
              >
                <Camera size={18} />
                <span>포토 모드</span>
              </button>
              <button
                type="button"
                className="m-tile"
                onClick={() => {
                  setMobileSheet(null)
                  setActiveModal('journal')
                }}
              >
                <BookOpen size={18} />
                <span>일지·도감</span>
              </button>
              <button
                type="button"
                className="m-tile"
                onClick={() => {
                  setMobileSheet(null)
                  setActiveModal('settings')
                }}
              >
                <Settings size={18} />
                <span>설정</span>
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  )
}
