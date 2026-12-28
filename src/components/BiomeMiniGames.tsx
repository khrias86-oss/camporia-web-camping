import { Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { WORLD_REWARD_META } from '../engine/WorldMiniGameSystem'
import type { WeatherType } from '../engine/biomes/types'
import { useGameStore, type WorldGameMode } from '../store/gameStore'

interface BiomeMiniGamesProps {
  onTriggerAction: (
    action: 'pebble' | 'cast' | 'reel' | 'aurora' | 'snowman' | 'note' | 'catch',
    value?: number
  ) => void
  onChooseScenario: (choiceId: string) => void
  onPlayNote: (freq: number) => void
}

interface ModeTab {
  mode: NonNullable<WorldGameMode>
  label: string
  hint: string
}

const SNOWMAN_STEP_LABELS = [
  '1/4 · 큰 바닥 눈덩이 굴리기',
  '2/4 · 몸통과 나뭇가지 팔 올리기',
  '3/4 · 얼굴과 당근 코 꽂기',
  '4/4 · 스타일 완성하기!',
]

const CHIME_KEYS = ['도', '레', '미', '솔', '라']
const RAIN_KEYS = ['톡', '똑', '타닥', '후두둑']

interface GameTicket {
  mode: NonNullable<WorldGameMode>
  label: string
  biomeId?: string
  weather: WeatherType
  hour?: number
}

const ALL_GAMES: GameTicket[] = [
  { mode: 'fireflies', label: '✨ 반딧불이', biomeId: 'mountain', weather: 'clear', hour: 21 },
  { mode: 'pebble', label: '💧 물수제비', biomeId: 'mountain', weather: 'clear', hour: 13 },
  { mode: 'clover', label: '🍀 네잎클로버', biomeId: 'mountain', weather: 'clear', hour: 13 },
  { mode: 'fishing', label: '🎣 파도 낚시', biomeId: 'beach', weather: 'clear', hour: 17.4 },
  { mode: 'kite', label: '🪁 연날리기', biomeId: 'beach', weather: 'clear', hour: 13 },
  { mode: 'sakura_petals', label: '🌸 벚꽃잎', biomeId: 'sakura', weather: 'clear', hour: 15 },
  { mode: 'cloud_chime', label: '🔔 크리스탈 풍경', biomeId: 'cloud-sea', weather: 'clear', hour: 17.4 },
  { mode: 'aurora', label: '🌌 오로라 공명', biomeId: 'antarctica', weather: 'clear', hour: 22 },
  { mode: 'meteors', label: '🌠 달빛 유성우', biomeId: 'space', weather: 'clear', hour: 12 },
  { mode: 'rain_chime', label: '🎋 대나무 빗소리', weather: 'rain' },
  { mode: 'mist_bell', label: '🎐 안개 풍경', weather: 'mist' },
  { mode: 'snowman', label: '⛄ 눈사람', weather: 'snow' },
  { mode: 'snowflakes', label: '❄️ 눈꽃 잡기', weather: 'snow' },
]

/** Sets up the right camp, sky and hour for a game, then starts it. */
function travelToGame(g: GameTicket): void {
  const s = useGameStore.getState()
  if (g.biomeId && g.biomeId !== s.biomeId) s.setBiome(g.biomeId)
  s.setWeather(g.weather)
  if (g.hour !== undefined) s.setHour(g.hour)
  s.setActiveActivity('biome_game')
  s.setActiveWorldGame(g.mode)
}

export function BiomeMiniGames({
  onTriggerAction,
  onChooseScenario,
  onPlayNote,
}: BiomeMiniGamesProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)
  const activeWorldGame = useGameStore((s) => s.activeWorldGame)
  const worldGameScore = useGameStore((s) => s.worldGameScore)
  const worldRewards = useGameStore((s) => s.worldRewards)
  const kiteHoldActive = useGameStore((s) => s.kiteHoldActive)
  const kiteAltitude = useGameStore((s) => s.kiteAltitude)
  const fishingPhase = useGameStore((s) => s.fishingPhase)
  const snowmanStep = useGameStore((s) => s.snowmanStep)
  const wearingRaincoat = useGameStore((s) => s.wearingRaincoat)
  const auroraBoost = useGameStore((s) => s.auroraBoost)
  const activeScenario = useGameStore((s) => s.activeScenario)

  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const setActiveWorldGame = useGameStore((s) => s.setActiveWorldGame)
  const setKiteHoldActive = useGameStore((s) => s.setKiteHoldActive)
  const toggleRaincoat = useGameStore((s) => s.toggleRaincoat)

  const isNight = hour >= 19.5 || hour < 5.8
  const [timingNeedle, setTimingNeedle] = useState(50)
  const [showAll, setShowAll] = useState(false)

  const availableTabs = useMemo<ModeTab[]>(() => {
    if (weather === 'rain') {
      return [
        {
          mode: 'rain_chime',
          label: '🎋 3D 대나무 빗소리',
          hint: '캠핑장에 세워진 3D 대나무를 직접 클릭하거나 아래 음을 눌러 합주하세요',
        },
      ]
    }
    if (weather === 'snow') {
      return [
        {
          mode: 'snowman',
          label: '⛄ 3D 눈사람 만들기',
          hint: '단계를 누를 때마다 캠핑장 왼쪽에 실제 3D 눈사람이 실시간으로 완성됩니다',
        },
        {
          mode: 'snowflakes',
          label: '❄️ 눈꽃 잡기',
          hint: '천천히 내려오는 커다란 눈꽃을 클릭해 6송이를 받아 보세요',
        },
      ]
    }
    if (weather === 'mist') {
      return [
        {
          mode: 'mist_bell',
          label: '🎐 3D 안개 풍경',
          hint: '안개 속 3D 청동 풍경을 클릭해 고요한 산울림을 울려보세요',
        },
      ]
    }

    if (biomeId === 'mountain') {
      return isNight
        ? [
            {
              mode: 'fireflies',
              label: '✨ 3D 반딧불이 잡기',
              hint: '캠핑장 주변을 날아다니는 빛나는 3D 반딧불이를 직접 클릭해 5마리 모아보세요!',
            },
            {
              mode: 'pebble',
              label: '💧 계곡 물수제비',
              hint: '황금 구간에 맞춰 던지면 실제 3D 돌멩이가 계곡 위로 퐁당퐁당 튕깁니다',
            },
          ]
        : [
            {
              mode: 'pebble',
              label: '💧 3D 계곡 물수제비',
              hint: '타이밍에 맞춰 던지면 3D 돌멩이가 계곡 위로 튕기며 소원 돌탑이 쌓입니다',
            },
            {
              mode: 'clover',
              label: '🍀 3D 네잎클로버',
              hint: '풀밭을 걸어 다니며 연둣빛으로 빛나는 3D 네잎클로버 3개를 찾아 클릭하세요!',
            },
          ]
    }
    if (biomeId === 'beach') {
      return isNight
        ? [
            {
              mode: 'fishing',
              label: '🎣 3D 달빛 파도 낚시',
              hint: '해변 3D 낚싯대를 던져 파도 위 찌가 출렁일 때 낚아채 보세요!',
            },
          ]
        : [
            {
              mode: 'fishing',
              label: '🎣 3D 파도 낚시',
              hint: '바다 위로 3D 찌를 던져 유리병 편지와 진주 소라를 건져 올려보세요',
            },
            {
              mode: 'kite',
              label: '🪁 3D 바닷바람 연날리기',
              hint: '연줄을 당겨 해변 하늘에 뜬 실제 3D 연을 황금 바람 구간에 5초간 띄워보세요!',
            },
          ]
    }
    if (biomeId === 'sakura') {
      return [
        {
          mode: 'sakura_petals',
          label: '🌸 3D 벚꽃잎 담기',
          hint: '언덕 위를 춤추듯 떠다니는 빛나는 3D 벚꽃잎 5송이를 직접 클릭해 담아보세요!',
        },
      ]
    }
    if (biomeId === 'cloud-sea') {
      return [
        {
          mode: 'cloud_chime',
          label: '🔔 3D 크리스탈 풍경',
          hint: '하늘에 떠 있는 5개의 3D 크리스탈을 직접 클릭하거나 아래 건반으로 6음 연주하세요',
        },
      ]
    }
    if (biomeId === 'antarctica') {
      return [
        {
          mode: 'aurora',
          label: '✨ 3D 오로라 공명',
          hint: '설원 위 3D 오로라 빙정을 클릭하거나 박자에 맞춰 눌러 하늘의 오로라를 깨우세요!',
        },
      ]
    }
    return [
      {
        mode: 'meteors',
        label: '🌠 3D 달빛 유성우',
        hint: '달 캠핑장 하늘을 스치는 빛나는 3D 별똥별 4개를 직접 클릭해 모아보세요!',
      },
    ]
  }, [biomeId, weather, isNight])

  // Auto-activate the appropriate 3D in-world mini-game whenever weather, biome, or day/night changes
  useEffect(() => {
    const valid = availableTabs.some((t) => t.mode === activeWorldGame)
    if (!valid && availableTabs.length > 0) {
      setActiveWorldGame(availableTabs[0].mode)
    }
  }, [availableTabs, activeWorldGame, setActiveWorldGame])

  // Smooth timing bar for Pebble Skip & Aurora Resonance
  useEffect(() => {
    if (activeWorldGame !== 'pebble' && activeWorldGame !== 'aurora') return
    let phase = 0
    const id = window.setInterval(() => {
      phase += 0.09
      setTimingNeedle(Math.round(50 + Math.sin(phase) * 44))
    }, 40)
    return () => window.clearInterval(id)
  }, [activeWorldGame])

  const currentTab = availableTabs.find((t) => t.mode === activeWorldGame) ?? availableTabs[0]
  const biomeRewards = worldRewards[biomeId] ?? []
  const accuracy01 = 1 - Math.abs(timingNeedle - 50) / 50

  return (
    <>
      {/* Sleek Non-Blocking Floating In-World 3D Mini-Game HUD */}
      <aside className="world-game-hud glass-strong" id="activity-biome-game" aria-label="3D 월드 힐링 놀이">
        <div className="world-hud-top">
          <div className="world-hud-title">
            <Sparkles size={15} color="#f5cf7a" />
            <span>{BiomeRegistry.get(biomeId).name} · 3D 월드 놀이</span>
          </div>

          <div className="world-hud-tabs">
            {availableTabs.map((tab) => (
              <button
                key={tab.mode}
                id={`btn-worldgame-${tab.mode}`}
                type="button"
                className={`world-tab-chip ${activeWorldGame === tab.mode ? 'active' : ''}`}
                onClick={() => setActiveWorldGame(tab.mode)}
              >
                {tab.label}
              </button>
            ))}
            {weather === 'rain' && (
              <button
                id="btn-toggle-raincoat"
                type="button"
                className={`world-tab-chip ${wearingRaincoat ? 'active' : ''}`}
                onClick={() => {
                  toggleRaincoat()
                  onPlayNote(523.25)
                }}
              >
                {wearingRaincoat ? '💛 우비 벗기' : '💛 노란 우비 입기'}
              </button>
            )}
          </div>

          <button
            type="button"
            className="close-btn"
            style={{ width: 26, height: 26 }}
            onClick={() => setActiveActivity(null)}
            aria-label="3D 놀이 닫기"
          >
            <X size={14} />
          </button>
        </div>

        <p className="world-hud-hint">{currentTab?.hint}</p>
        <button
          id="btn-all-games"
          type="button"
          className={`world-tab-chip ${showAll ? 'active' : ''}`}
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          전체 놀이 13종
        </button>
        {showAll && (
          <div className="world-all-grid">
            {ALL_GAMES.map((g) => (
              <button
                key={g.mode}
                type="button"
                className={`world-tab-chip ${activeWorldGame === g.mode ? 'active' : ''}`}
                onClick={() => {
                  travelToGame(g)
                  setShowAll(false)
                }}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}

        {/* Contextual Compact Action Controls (leaves 3D campsite completely open for walking & clicking!) */}
        <div className="world-hud-controls">
          {(activeWorldGame === 'fireflies' ||
            activeWorldGame === 'clover' ||
            activeWorldGame === 'sakura_petals' ||
            activeWorldGame === 'snowflakes' ||
            activeWorldGame === 'meteors') && (
            <div className="world-action-row">
            <div className="world-progress-pill">
              <span>
                {activeWorldGame === 'fireflies'
                  ? `✨ 잡은 3D 반딧불이: ${worldGameScore}/5 (월드에서 직접 클릭!)`
                  : activeWorldGame === 'clover'
                    ? `🍀 찾은 3D 네잎클로버: ${worldGameScore}/3 (빛나는 풀 클릭!)`
                    : activeWorldGame === 'sakura_petals'
                      ? `🌸 담은 3D 벚꽃잎: ${worldGameScore}/5 (날아다니는 꽃잎 클릭!)`
                      : activeWorldGame === 'snowflakes'
                        ? `❄️ 받은 눈꽃: ${worldGameScore}/6 (내려오는 눈꽃 클릭!)`
                        : `🌠 모은 3D 별똥별: ${worldGameScore}/4 (하늘 유성 클릭!)`}
              </span>
            </div>
              <button
                id="btn-catch-next"
                type="button"
                className="world-act-btn primary"
                onClick={() => onTriggerAction('catch')}
              >
                가까운 것 담기
              </button>
            </div>
          )}

          {activeWorldGame === 'pebble' && (
            <div className="world-action-row">
              <div className="meter-track" style={{ flex: 1, margin: 0 }}>
                <div className="meter-sweet-zone" style={{ left: '38%', width: '24%' }} />
                <div className="gauge-needle" style={{ left: `${timingNeedle}%` }} />
              </div>
              <button
                id="btn-throw-pebble"
                type="button"
                className="world-act-btn primary"
                onClick={() => onTriggerAction('pebble', accuracy01)}
              >
                💧 3D 돌멩이 던지기
              </button>
            </div>
          )}

          {activeWorldGame === 'kite' && (
            <div className="world-action-row">
              <div className="meter-track" style={{ flex: 1, margin: 0 }}>
                <div className="meter-sweet-zone" style={{ left: '48%', width: '36%' }} />
                <div className="gauge-needle" style={{ left: `${kiteAltitude}%` }} />
              </div>
              <button
                id="btn-pull-kite"
                type="button"
                className="world-act-btn primary"
                onPointerDown={() => {
                  setKiteHoldActive(true)
                  onPlayNote(523.25)
                }}
                onPointerUp={() => setKiteHoldActive(false)}
                onPointerLeave={() => setKiteHoldActive(false)}
                onPointerCancel={() => setKiteHoldActive(false)}
              >
                {kiteHoldActive ? `🪁 상승 중 (${worldGameScore}/5초)` : `🪁 꾹 눌러 연줄 당기기 (${worldGameScore}/5초)`}
              </button>
            </div>
          )}

          {activeWorldGame === 'fishing' && (
            <div className="world-action-row">
              {fishingPhase === 'idle' && (
                <button
                  id="btn-cast-line"
                  type="button"
                  className="world-act-btn primary"
                  onClick={() => onTriggerAction('cast')}
                >
                  🎣 바다로 3D 낚싯줄 던지기
                </button>
              )}
              {fishingPhase === 'casting' && (
                <div className="world-progress-pill">🌊 해변 3D 파도 위 찌를 지켜보는 중…</div>
              )}
              {fishingPhase === 'bite' && (
                <button
                  id="btn-reel-line"
                  type="button"
                  className="world-act-btn primary"
                  onClick={() => onTriggerAction('reel')}
                >
                  ✨ 찌가 출렁! 지금 당기기!
                </button>
              )}
            </div>
          )}

          {activeWorldGame === 'cloud_chime' && (
            <div className="world-action-row" style={{ gap: 6 }}>
              {CHIME_KEYS.map((k, idx) => (
                <button
                  key={k}
                  type="button"
                  className="world-note-btn"
                  onClick={() => onTriggerAction('note', idx)}
                >
                  🔔 {k}
                </button>
              ))}
              <span className="world-mini-count">{worldGameScore}/6</span>
            </div>
          )}

          {activeWorldGame === 'aurora' && (
            <div className="world-action-row">
              <div className="meter-track" style={{ flex: 1, margin: 0 }}>
                <div className="meter-sweet-zone" style={{ left: '36%', width: '28%' }} />
                <div className="gauge-needle" style={{ left: `${timingNeedle}%` }} />
              </div>
              <button
                id="btn-pulse-aurora"
                type="button"
                className="world-act-btn primary"
                onClick={() => onTriggerAction('aurora', accuracy01)}
              >
                ✨ 오로라 파동 ({Math.round(auroraBoost * 100)}%)
              </button>
            </div>
          )}

          {activeWorldGame === 'rain_chime' && (
            <div className="world-action-row" style={{ gap: 6 }}>
              {RAIN_KEYS.map((k, idx) => (
                <button
                  key={k}
                  type="button"
                  className="world-note-btn"
                  onClick={() => onTriggerAction('note', idx)}
                >
                  💧 {k}
                </button>
              ))}
              <span className="world-mini-count">{worldGameScore}/5</span>
            </div>
          )}

          {activeWorldGame === 'snowman' && (
            <div className="world-action-row">
              {snowmanStep < 4 ? (
                <button
                  id="btn-build-snowman"
                  type="button"
                  className="world-act-btn primary"
                  onClick={() => onTriggerAction('snowman')}
                >
                  ⛄ {SNOWMAN_STEP_LABELS[snowmanStep]}
                </button>
              ) : (
                <div className="world-progress-pill">
                  ⛄ 캠핑장에 3D 눈사람과 얼음 등불이 완성되었어요! 직접 클릭해 보세요
                </div>
              )}
            </div>
          )}

          {activeWorldGame === 'mist_bell' && (
            <div className="world-action-row">
              <button
                type="button"
                className="world-act-btn primary"
                onClick={() => onTriggerAction('note', 0)}
              >
                🎐 3D 청동 풍경 울리기 ({worldGameScore}/3)
              </button>
            </div>
          )}
        </div>

        {/* Unlocked Persistent 3D Souvenirs in This Biome */}
        {biomeRewards.length > 0 && (
          <div className="world-souvenir-strip">
            <span className="world-souvenir-label">배치된 3D 추억 오브제:</span>
            {biomeRewards.map((rid) => {
              const meta = WORLD_REWARD_META[rid]
              return (
                <span key={rid} className="world-souvenir-chip" title={meta.hint}>
                  {meta.emoji} {meta.name}
                </span>
              )
            })}
          </div>
        )}
      </aside>

      {/* Multi-Branch Interactive Narrative Scenario Card */}
      {activeScenario && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ zIndex: 45 }}>
          <div className="scenario-card glass-strong" id={`scenario-${activeScenario.id}`}>
            <div className="scenario-emoji">{activeScenario.emoji}</div>
            <h3 className="scenario-title">{activeScenario.title}</h3>
            <p className="scenario-prompt">{activeScenario.prompt}</p>
            <div className="scenario-choices">
              {activeScenario.choices.map((ch) => (
                <button
                  key={ch.id}
                  id={`btn-choice-${ch.id}`}
                  type="button"
                  className="scenario-choice-btn"
                  onClick={() => onChooseScenario(ch.id)}
                >
                  <span className="scenario-choice-label">{ch.label}</span>
                  <span className="scenario-choice-desc">{ch.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
