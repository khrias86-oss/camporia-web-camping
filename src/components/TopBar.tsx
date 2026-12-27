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
  Settings,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { useGameStore } from '../store/gameStore'

interface TopBarProps {
  onToggleZenMode: () => void
}

function formatHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24)
  const m = Math.floor((hour - Math.floor(hour)) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function TopBar({ onToggleZenMode }: TopBarProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const seatedPerspective = useGameStore((s) => s.seatedPerspective)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)
  const audioMuted = useGameStore((s) => s.audioMuted)
  const activeActivity = useGameStore((s) => s.activeActivity)

  const setPerspective = useGameStore((s) => s.setPerspective)
  const setCameraMode = useGameStore((s) => s.setCameraMode)
  const setHour = useGameStore((s) => s.setHour)
  const setWeather = useGameStore((s) => s.setWeather)
  const setActiveModal = useGameStore((s) => s.setActiveModal)
  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const toggleMute = useGameStore((s) => s.toggleMute)

  const biome = BiomeRegistry.get(biomeId)
  const isFirstPerson =
    cameraMode === 'first_person' ||
    cameraMode === 'tent_rest' ||
    (cameraMode === 'seated' && seatedPerspective === 'first_person')

  return (
    <header className="hud-topbar" aria-label="상단 캠핑 컨트롤">
      {/* Left: Biome + Time + Weather */}
      <div className="hud-group">
        <button
          id="btn-open-maps"
          type="button"
          className="pill-btn glass-panel"
          onClick={() => setActiveModal('maps')}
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
            onClick={() => setHour(6.0)}
            title="새벽"
          >
            <Sunrise size={15} />
          </button>
          <button
            type="button"
            className={`mini-seg-btn ${hour >= 9 && hour < 16.5 ? 'active' : ''}`}
            onClick={() => setHour(13.0)}
            title="낮"
          >
            <Sun size={15} />
          </button>
          <button
            type="button"
            className={`mini-seg-btn ${hour >= 16.5 && hour < 20 ? 'active' : ''}`}
            onClick={() => setHour(18.0)}
            title="노을"
          >
            <Sunset size={15} />
          </button>
          <button
            type="button"
            className={`mini-seg-btn ${hour >= 20 || hour < 5 ? 'active' : ''}`}
            onClick={() => setHour(22.5)}
            title="별밤"
          >
            <Moon size={15} />
          </button>

          <span className="divider-v" />

          <button
            id="btn-weather-clear"
            type="button"
            className={`mini-seg-btn ${weather === 'clear' ? 'active' : ''}`}
            onClick={() => setWeather('clear')}
            title="맑음"
          >
            <Sun size={15} />
          </button>
          <button
            id="btn-weather-rain"
            type="button"
            className={`mini-seg-btn ${weather === 'rain' ? 'active' : ''}`}
            onClick={() => setWeather('rain')}
            title="우중 캠핑 (비)"
          >
            <CloudRain size={15} />
          </button>
          <button
            id="btn-weather-mist"
            type="button"
            className={`mini-seg-btn ${weather === 'mist' ? 'active' : ''}`}
            onClick={() => setWeather('mist')}
            title="물안개"
          >
            <CloudFog size={15} />
          </button>
          <button
            id="btn-weather-snow"
            type="button"
            className={`mini-seg-btn ${weather === 'snow' ? 'active' : ''}`}
            onClick={() => setWeather('snow')}
            title="설경 캠핑 (함박눈)"
          >
            <Snowflake size={15} />
          </button>
        </div>
      </div>

      {/* Right: [3인칭 | 1인칭], 힐링 놀이, 별자리, 방치 힐링, 자연음, 포토, 일지, 설정 */}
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
            onClick={() => setPerspective('third_person')}
          >
            <User size={14} />
            <span>3인칭</span>
          </button>
          <button
            id="btn-cam-1p"
            type="button"
            className={`persp-seg ${isFirstPerson ? 'active' : ''}`}
            onClick={() => setPerspective('first_person')}
          >
            <Eye size={14} />
            <span>1인칭</span>
          </button>
        </div>

        <button
          id="btn-biome-game"
          type="button"
          className={`pill-btn glass-panel ${activeActivity === 'biome_game' ? 'active' : ''}`}
          onClick={() =>
            setActiveActivity(activeActivity === 'biome_game' ? null : 'biome_game')
          }
          title="이 캠핑장의 소소한 힐링 놀이"
        >
          <Gamepad2 size={15} />
          <span>힐링 놀이</span>
        </button>

        <button
          id="btn-stargaze"
          type="button"
          className={`pill-btn glass-panel ${activeActivity === 'stargaze' ? 'active' : ''}`}
          onClick={() => {
            if (activeActivity === 'stargaze') {
              setActiveActivity(null)
            } else {
              if (hour > 5 && hour < 20) setHour(22.6)
              setActiveActivity('stargaze')
            }
          }}
          title="별자리 도감 & 은하수 관측"
        >
          <Sparkles size={15} />
          <span className="hide-xs">별자리</span>
        </button>

        <button
          id="btn-zen-mode"
          type="button"
          className="pill-btn glass-panel"
          onClick={onToggleZenMode}
          title="장시간 방치 힐링 & 집중 타이머 모드"
        >
          <Hourglass size={15} />
          <span className="hide-xs">방치 힐링</span>
        </button>

        <button
          id="btn-open-mixer"
          type="button"
          className="pill-btn pill-icon-only glass-panel"
          onClick={() => setActiveModal('mixer')}
          title="자연음 ASMR 믹서"
          aria-label="자연음 믹서"
        >
          {audioMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>

        <button
          id="btn-mute-quick"
          type="button"
          className="pill-btn pill-icon-only glass-panel hide-xs"
          onClick={toggleMute}
          title="음소거 토글 (M)"
          aria-label="음소거 토글"
          style={{ display: 'none' }}
        >
          {audioMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>

        <button
          id="btn-photo-mode"
          type="button"
          className="pill-btn pill-icon-only glass-panel"
          onClick={() => setCameraMode('photo')}
          title="포토 모드 (P)"
          aria-label="포토 모드"
        >
          <Camera size={16} />
        </button>

        <button
          id="btn-open-journal"
          type="button"
          className="pill-btn pill-icon-only glass-panel"
          onClick={() => setActiveModal('journal')}
          title="캠핑 일지"
          aria-label="캠핑 일지"
        >
          <BookOpen size={16} />
        </button>

        <button
          id="btn-open-settings"
          type="button"
          className="pill-btn pill-icon-only glass-panel"
          onClick={() => setActiveModal('settings')}
          title="설정 및 조작법"
          aria-label="설정"
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  )
}
