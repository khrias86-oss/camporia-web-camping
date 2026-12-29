import { useEffect, useState } from 'react'
import { useEngine } from '../../engine/EngineContext'
import type { WeatherType } from '../../engine/biomes/types'
import { useGameStore, type WorldGameMode } from '../../store/gameStore'
import { Stage, type StageChip } from './Stage'

type Mode = NonNullable<WorldGameMode>

interface GameSpec {
  mode: Mode
  emoji: string
  name: string
  /** What to do with your hands. */
  how: string
  goal?: number
  biomeId?: string
  weather: WeatherType
  hour?: number
}

const GAMES: GameSpec[] = [
  { mode: 'fireflies', emoji: '✨', name: '반딧불이', how: '걸어 다니며 반짝이는 빛을 톡', goal: 5, biomeId: 'mountain', weather: 'clear', hour: 21 },
  { mode: 'pebble', emoji: '🪨', name: '물수제비', how: '물을 향해 손끝으로 휙 튕기기', biomeId: 'mountain', weather: 'clear', hour: 13 },
  { mode: 'clover', emoji: '🍀', name: '네잎클로버', how: '풀밭에서 연둣빛으로 빛나는 잎을 톡', goal: 3, biomeId: 'mountain', weather: 'clear', hour: 13 },
  { mode: 'fishing', emoji: '🎣', name: '파도 낚시', how: '톡 쳐서 던지고, 찌가 출렁이면 또 톡', biomeId: 'beach', weather: 'clear', hour: 17.4 },
  { mode: 'kite', emoji: '🪁', name: '연날리기', how: '꾹 눌러 연을 금빛 바람에 띄우기', goal: 5, biomeId: 'beach', weather: 'clear', hour: 13 },
  { mode: 'sakura_petals', emoji: '🌸', name: '벚꽃잎 담기', how: '춤추듯 떠다니는 꽃잎을 톡', goal: 5, biomeId: 'sakura', weather: 'clear', hour: 15 },
  { mode: 'cloud_chime', emoji: '🔔', name: '크리스탈 풍경', how: '떠 있는 크리스탈을 두드려 연주하기', goal: 6, biomeId: 'cloud-sea', weather: 'clear', hour: 17.4 },
  { mode: 'aurora', emoji: '🌌', name: '오로라 공명', how: '빛이 가운데 올 때 눌러 하늘을 깨우기', biomeId: 'antarctica', weather: 'clear', hour: 22 },
  { mode: 'meteors', emoji: '🌠', name: '달빛 유성우', how: '하늘을 스치는 별똥별을 톡', goal: 4, biomeId: 'space', weather: 'clear', hour: 12 },
  { mode: 'echo', emoji: '🗣️', name: '메아리', how: '빛이 가운데 올 때 외치면 협곡이 대답해요', goal: 3, biomeId: 'canyon', weather: 'clear', hour: 17 },
  { mode: 'rain_chime', emoji: '🎋', name: '대나무 빗소리', how: '대나무를 두드려 비와 합주하기', goal: 5, weather: 'rain' },
  { mode: 'mist_bell', emoji: '🎐', name: '안개 풍경', how: '청동 풍경을 울려 메아리 듣기', goal: 3, weather: 'mist' },
  { mode: 'snowman', emoji: '⛄', name: '눈사람', how: '눈덩이를 굴려 차근차근 만들기', weather: 'snow' },
  { mode: 'snowflakes', emoji: '❄️', name: '눈꽃 잡기', how: '천천히 내려오는 큰 눈꽃을 톡', goal: 6, weather: 'snow' },
]
const BY_MODE = new Map(GAMES.map((g) => [g.mode, g]))
const COLLECTING = new Set<Mode>(['fireflies', 'clover', 'sakura_petals', 'snowflakes', 'meteors'])

const SNOWMAN_STEPS = ['바닥 눈덩이 굴리기', '몸통과 팔 올리기', '얼굴과 당근 코', '스타일 완성하기']
const CHIME_KEYS = ['도', '레', '미', '솔', '라']
const RAIN_KEYS = ['톡', '똑', '타닥', '후둑']

/** Games that suit this camp, sky and hour. The first is the one to start with. */
function gamesHere(biomeId: string, weather: WeatherType, night: boolean): Mode[] {
  if (weather === 'rain') return ['rain_chime']
  if (weather === 'snow') return ['snowman', 'snowflakes']
  if (weather === 'mist') return ['mist_bell']
  switch (biomeId) {
    case 'mountain':
      return night ? ['fireflies', 'pebble'] : ['pebble', 'clover']
    case 'beach':
      return night ? ['fishing'] : ['fishing', 'kite']
    case 'sakura':
      return ['sakura_petals']
    case 'canyon':
      return ['echo']
    case 'cloud-sea':
      return ['cloud_chime']
    case 'antarctica':
      return ['aurora']
    default:
      return ['meteors']
  }
}

/** Sets up the right camp, sky and hour for a game, then starts it. */
function travelTo(g: GameSpec): void {
  const s = useGameStore.getState()
  if (g.biomeId && g.biomeId !== s.biomeId) s.setBiome(g.biomeId)
  s.setWeather(g.weather)
  if (g.hour !== undefined) s.setHour(g.hour)
  s.setActiveActivity('biome_game')
  s.setActiveWorldGame(g.mode)
}

/** A light swinging along a track. Its position when pressed decides how well the beat was met. */
function RhythmButton({ id, label, onHit }: { id: string; label: string; onHit: (accuracy: number) => void }) {
  const [needle, setNeedle] = useState(50)
  useEffect(() => {
    let raf = 0
    let last = 0
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick)
      if (t - last < 32) return
      last = t
      setNeedle(50 + Math.sin(t * 0.00225) * 44)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <button id={id} type="button" className="stage-primary rhythm" onClick={() => onHit(1 - Math.abs(needle - 50) / 50)}>
      <span className="rhythm-track">
        <i style={{ left: `${needle}%` }} />
      </span>
      {label}
    </button>
  )
}

export function PlayStage() {
  const engine = useEngine()
  const biomeId = useGameStore((s) => s.biomeId)
  const weather = useGameStore((s) => s.weather)
  const night = useGameStore((s) => s.hour >= 19.5 || s.hour < 5.8)
  const mode = useGameStore((s) => s.activeWorldGame)
  const score = useGameStore((s) => s.worldGameScore)
  const phase = useGameStore((s) => s.fishingPhase)
  const altitude = useGameStore((s) => s.kiteAltitude)
  const pulling = useGameStore((s) => s.kiteHoldActive)
  const snowmanStep = useGameStore((s) => s.snowmanStep)
  const raincoat = useGameStore((s) => s.wearingRaincoat)
  const scenario = useGameStore((s) => !!s.activeScenario)
  const flying = useGameStore((s) => s.actionInFlight)
  const best = useGameStore((s) => s.biomeBestScores.mountain ?? 0)
  const s = useGameStore.getState

  const here = gamesHere(biomeId, weather, night)
  const playable = mode !== null && (here.includes(mode) || (BY_MODE.get(mode)?.weather === weather && [undefined, biomeId].includes(BY_MODE.get(mode)?.biomeId)))
  const first = here[0]
  useEffect(() => {
    if (!playable) s().setActiveWorldGame(first)
  }, [playable, first, s])

  const spec = BY_MODE.get(mode ?? first) ?? GAMES[0]
  const act = (action: Parameters<NonNullable<typeof engine.current>['triggerWorldGameAction']>[0], value?: number) =>
    engine.current?.triggerWorldGameAction(action, value)

  const chips: StageChip[] = here.map((m) => {
    const g = BY_MODE.get(m) as GameSpec
    return { id: `game-${m}`, icon: g.emoji, label: g.name, active: mode === m, onPress: () => s().setActiveWorldGame(m) }
  })
  if (weather === 'rain') {
    chips.push({ id: 'raincoat', icon: '💛', label: raincoat ? '우비 벗기' : '우비 입기', active: raincoat, onPress: () => s().toggleRaincoat() })
  }
  chips.push({
    id: 'all-games',
    icon: '🎲',
    label: '다른 놀이',
    tray: (
      <div className="tray-grid">
        {GAMES.map((g) => (
          <button key={g.mode} type="button" className={`tray-pill ${mode === g.mode ? 'active' : ''}`} onClick={() => travelTo(g)}>
            {g.emoji} {g.name}
          </button>
        ))}
      </div>
    ),
  })

  let action: React.ReactNode
  if (COLLECTING.has(spec.mode)) {
    action = (
      <button id="btn-catch-next" type="button" className="stage-primary" onClick={() => act('catch')}>
        {spec.emoji} 가까운 것 담기
      </button>
    )
  } else if (spec.mode === 'pebble') {
    action = <RhythmButton id="btn-throw-pebble" label="🪨 박자 맞춰 던지기" onHit={(a) => act('pebble', a)} />
  } else if (spec.mode === 'aurora') {
    action = <RhythmButton id="btn-pulse-aurora" label="🌌 오로라 울리기" onHit={(a) => act('aurora', a)} />
  } else if (spec.mode === 'echo') {
    action = <RhythmButton id="btn-echo" label="🗣️ 야호 외치기" onHit={(a) => act('echo', a)} />
  } else if (spec.mode === 'kite') {
    action = (
      <>
        <button type="button" className="hold-key" aria-pressed={pulling} onClick={() => s().setKiteHoldActive(!pulling)}>
          {pulling ? '연줄 놓기' : '연줄 당기기'}
        </button>
        <div className="kite-gauge" role="meter" aria-label="연 높이" aria-valuenow={altitude} aria-valuemin={0} aria-valuemax={100}>
          <span className="gold" />
          <i style={{ left: `${altitude}%` }} />
        </div>
      </>
    )
  } else if (spec.mode === 'fishing') {
    action =
      phase === 'casting' ? undefined : (
        <button
          id={phase === 'bite' ? 'btn-reel-line' : 'btn-cast-line'}
          type="button"
          className={`stage-primary ${phase === 'bite' ? 'urgent' : ''}`}
          onClick={() => act(phase === 'bite' ? 'reel' : 'cast')}
        >
          {phase === 'bite' ? '✨ 지금 당기기!' : '🎣 던지기'}
        </button>
      )
  } else if (spec.mode === 'snowman' && snowmanStep < 4) {
    action = (
      <button id="btn-build-snowman" type="button" className="stage-primary" onClick={() => act('snowman')}>
        ⛄ {snowmanStep + 1}/4 {SNOWMAN_STEPS[snowmanStep]}
      </button>
    )
  } else if (spec.mode === 'cloud_chime' || spec.mode === 'rain_chime') {
    action = (
      <div className="note-keys">
        {(spec.mode === 'cloud_chime' ? CHIME_KEYS : RAIN_KEYS).map((k, i) => (
          <button key={k} type="button" onClick={() => act('note', i)}>
            {k}
          </button>
        ))}
      </div>
    )
  } else if (spec.mode === 'mist_bell') {
    action = (
      <button type="button" className="stage-primary" onClick={() => act('note', 0)}>
        🎐 풍경 울리기
      </button>
    )
  }

  const caption =
    spec.mode === 'fishing' && phase === 'casting'
      ? '찌를 가만히 지켜보세요…'
      : spec.mode === 'snowman' && snowmanStep >= 4
        ? '눈사람이 완성됐어요! 톡 건드려 보세요'
        : spec.how

  const tally = spec.goal
    ? `${Math.min(score, spec.goal)}/${spec.goal}`
    : spec.mode === 'pebble'
      ? best > 0
        ? `최고 ${best}번`
        : ''
      : score > 0
        ? score
        : ''

  return (
    <Stage
      id="activity-biome-game"
      label={spec.name}
      caption={
        <>
          <b>
            {spec.emoji} {tally}
          </b>
          {caption}
        </>
      }
      closeLabel="놀이 그만하기"
      onClose={() => s().setActiveActivity(null)}
      chips={chips}
      action={action}
      pinned={phase === 'bite'}
      quiet={flying || scenario}
      walking={COLLECTING.has(spec.mode)}
    >
      {flying && score > 0 && (
        <div key={score} className="skip-count" aria-live="polite">
          {score}
        </div>
      )}
    </Stage>
  )
}
