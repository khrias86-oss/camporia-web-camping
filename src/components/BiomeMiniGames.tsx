import { CloudFog, CloudRain, Snowflake, Sun, Waves, Wind, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { useGameStore } from '../store/gameStore'

interface BiomeMiniGamesProps {
  onPlayNote: (freq: number) => void
}

const BEACH_CATCHES = [
  { name: '황금빛 노을 도미', emoji: '🐟', note: '반짝이는 비늘을 감상하고 바다로 다시 보내주었습니다.' },
  { name: '은빛 파도 정어리', emoji: '🐠', note: '작고 귀여운 물고기가 꼬리를 흔들며 헤엄쳐 갔어요.' },
  { name: '진주 품은 소라', emoji: '🐚', note: '귀에 대면 먼 바다의 노을 파도 소리가 들립니다.' },
  {
    name: '유리병 속 따뜻한 편지',
    emoji: '🍾',
    note: '“오늘 하루도 충분히 잘 버텨냈어. 잠시 숨 고르고 가도 괜찮아.”',
  },
  {
    name: '유리병 속 별빛 메모',
    emoji: '💌',
    note: '“파도는 늘 돌아오듯, 좋은 날도 반드시 다시 밀려온대.”',
  },
]

const COSMIC_FORTUNES = [
  '오늘 밤 당신의 고민은 달의 중력처럼 1/6로 가벼워집니다.',
  '푸른 지구 너머에서 예상치 못한 반가운 소식이 날아오고 있어요.',
  '잠시 멈춰 하늘을 바라본 이 순간이 내일의 가장 큰 힘이 됩니다.',
  '달토끼가 찧어준 행운이 오늘 하루를 포근하게 감쌀 거예요.',
]

const CHIME_NOTES = [
  { label: '도', freq: 523.25 },
  { label: '레', freq: 587.33 },
  { label: '미', freq: 659.25 },
  { label: '솔', freq: 783.99 },
  { label: '라', freq: 880.0 },
]

const RAIN_DRUM_NOTES = [
  { label: '톡', freq: 392.0 },
  { label: '똑', freq: 440.0 },
  { label: '타닥', freq: 523.25 },
  { label: '후두둑', freq: 659.25 },
]

const SNOWMAN_STEPS = [
  '커다란 아래 눈덩이 굴리기',
  '동그란 몸통 눈덩이 올리기',
  '귀여운 얼굴과 당근 코 꽂기',
  '빨간 목도리와 모자 씌워 완성!',
]

export function BiomeMiniGames({ onPlayNote }: BiomeMiniGamesProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)
  const bestScores = useGameStore((s) => s.biomeBestScores)
  const auroraBoost = useGameStore((s) => s.auroraBoost)
  const wearingRaincoat = useGameStore((s) => s.wearingRaincoat)
  const snowmanBuilt = useGameStore((s) => s.snowmanBuilt)

  const setActiveActivity = useGameStore((s) => s.setActiveActivity)
  const recordBiomeScore = useGameStore((s) => s.recordBiomeScore)
  const setAuroraBoost = useGameStore((s) => s.setAuroraBoost)
  const toggleRaincoat = useGameStore((s) => s.toggleRaincoat)
  const setSnowmanBuilt = useGameStore((s) => s.setSnowmanBuilt)
  const addJournalEntry = useGameStore((s) => s.addJournalEntry)
  const showToast = useGameStore((s) => s.showToast)

  const isNight = hour >= 19.5 || hour < 5.8

  // Weather-specific states
  const [rainTab, setRainTab] = useState<'raincoat' | 'drum'>('raincoat')
  const [rainBeats, setRainBeats] = useState(0)
  const [snowTab, setSnowTab] = useState<'snowman' | 'flakes'>('snowman')
  const [snowmanStep, setSnowmanStep] = useState(snowmanBuilt ? 4 : 0)
  const [flakesCaught, setFlakesCaught] = useState(0)
  const [mistEchoes, setMistEchoes] = useState(0)

  // Mountain clear states (day: pebble skip + clover; night: firefly jar + pebble skip)
  const [forestTab, setForestTab] = useState<'primary' | 'secondary'>('primary')
  const [skipGauge, setSkipGauge] = useState(50)
  const [lastSkips, setLastSkips] = useState<number | null>(null)
  const [jarCount, setJarCount] = useState(0)
  const [cloversFound, setCloversFound] = useState(0)
  const [cloverPos, setCloverPos] = useState({ x: 54, y: 46 })
  const [fireflies, setFireflies] = useState<Array<{ id: number; x: number; y: number }>>(() =>
    Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      x: 15 + ((i * 19) % 70),
      y: 18 + ((i * 29) % 62),
    }))
  )

  // Beach states (day: fishing + kite; night: moonlit fishing)
  const [beachTab, setBeachTab] = useState<'fishing' | 'kite'>('fishing')
  const [fishPhase, setFishPhase] = useState<'idle' | 'waiting' | 'bite'>('idle')
  const [lastCatch, setLastCatch] = useState<(typeof BEACH_CATCHES)[number] | null>(null)
  const [kiteHeight, setKiteHeight] = useState(48)
  const [kiteHold, setKiteHold] = useState(false)
  const [kiteSeconds, setKiteSeconds] = useState(0)

  // Cloud / Antarctica / Space states
  const [chimeCount, setChimeCount] = useState(0)
  const [auroraPulse, setAuroraPulse] = useState(50)
  const [meteors, setMeteors] = useState<Array<{ id: number; x: number; y: number }>>([
    { id: 1, x: 18, y: 24 },
    { id: 2, x: 64, y: 52 },
  ])
  const [caughtStars, setCaughtStars] = useState(0)
  const [lastFortune, setLastFortune] = useState<string | null>(null)

  useEffect(() => {
    if (weather !== 'clear' || (biomeId !== 'mountain' && biomeId !== 'antarctica')) return
    let t = 0
    const id = window.setInterval(() => {
      t += 0.08
      const val = Math.round(50 + Math.sin(t) * 44)
      if (biomeId === 'mountain') setSkipGauge(val)
      if (biomeId === 'antarctica') setAuroraPulse(val)
    }, 45)
    return () => window.clearInterval(id)
  }, [biomeId, weather])

  useEffect(() => {
    if (weather !== 'clear' || !isNight || biomeId !== 'mountain') return
    const id = window.setInterval(() => {
      setFireflies((prev) =>
        prev.map((f) => ({
          ...f,
          x: Math.max(10, Math.min(88, f.x + (Math.random() - 0.5) * 14)),
          y: Math.max(14, Math.min(84, f.y + (Math.random() - 0.5) * 14)),
        }))
      )
    }, 950)
    return () => window.clearInterval(id)
  }, [biomeId, weather, isNight])

  useEffect(() => {
    if (weather !== 'clear' || isNight || biomeId !== 'beach' || beachTab !== 'kite') return
    const id = window.setInterval(() => {
      setKiteHeight((h) => {
        const breeze = Math.sin(Date.now() * 0.0022) * 1.1
        const next = Math.max(12, Math.min(92, h + (kiteHold ? 3.2 : -1.8) + breeze))
        if (next >= 46 && next <= 82) {
          setKiteSeconds((s) => {
            const ns = s + 0.06
            recordBiomeScore('beach-kite', Math.floor(ns))
            return ns
          })
        }
        return next
      })
    }, 60)
    return () => window.clearInterval(id)
  }, [biomeId, weather, isNight, beachTab, kiteHold, recordBiomeScore])

  useEffect(() => {
    if (weather !== 'clear' || biomeId !== 'space') return
    const id = window.setInterval(() => {
      setMeteors((prev) =>
        prev.map((m) => {
          const nx = m.x + 5.5
          const ny = m.y + 2.4
          if (nx > 92 || ny > 86) {
            return { id: m.id + 10, x: 8 + Math.random() * 25, y: 12 + Math.random() * 40 }
          }
          return { ...m, x: nx, y: ny }
        })
      )
    }, 260)
    return () => window.clearInterval(id)
  }, [biomeId, weather])

  const throwPebble = () => {
    const accuracy = 1 - Math.abs(skipGauge - 50) / 50
    const skips = Math.max(1, Math.min(9, Math.round(1 + accuracy * 7.6)))
    setLastSkips(skips)
    recordBiomeScore('mountain', skips)
    onPlayNote(330 + skips * 55)
    showToast(`💧 계곡 위로 돌멩이가 ${skips}번 퐁당퐁당 튕겼습니다!`)
  }

  const catchFirefly = (id: number) => {
    const next = jarCount + 1
    setJarCount(next)
    recordBiomeScore('mountain-firefly', next)
    onPlayNote(660 + (next % 5) * 90)
    setFireflies((prev) =>
      prev.map((f) =>
        f.id === id ? { id: Date.now() + Math.random(), x: 14 + Math.random() * 72, y: 16 + Math.random() * 68 } : f
      )
    )
  }

  const pickClover = () => {
    const next = cloversFound + 1
    setCloversFound(next)
    onPlayNote(587.33 + (next % 4) * 80)
    setCloverPos({ x: 16 + Math.random() * 68, y: 20 + Math.random() * 62 })
    showToast(`🍀 행운의 네잎클로버를 발견했습니다! (${next}개)`)
  }

  const castFishingLine = () => {
    setLastCatch(null)
    setFishPhase('waiting')
    onPlayNote(392)
    window.setTimeout(() => {
      setFishPhase('bite')
      onPlayNote(659.25)
    }, 1700 + Math.random() * 1400)
  }

  const reelFishingLine = () => {
    const pick = BEACH_CATCHES[Math.floor(Math.random() * BEACH_CATCHES.length)]
    setLastCatch(pick)
    setFishPhase('idle')
    recordBiomeScore('beach', (bestScores.beach ?? 0) + 1)
    onPlayNote(523.25)
    window.setTimeout(() => onPlayNote(783.99), 120)
    showToast(`${pick.emoji} ${pick.name}을(를) 건져 올렸습니다!`)
  }

  const pulseAurora = () => {
    const accuracy = 1 - Math.abs(auroraPulse - 50) / 50
    const nextBoost = Math.min(1, auroraBoost + 0.14 + accuracy * 0.22)
    setAuroraBoost(nextBoost)
    recordBiomeScore('antarctica', Math.round(nextBoost * 100))
    onPlayNote(440 + nextBoost * 340)
  }

  const catchMeteor = (id: number) => {
    const next = caughtStars + 1
    setCaughtStars(next)
    recordBiomeScore('space', next)
    setLastFortune(COSMIC_FORTUNES[next % COSMIC_FORTUNES.length])
    onPlayNote(880 + (next % 4) * 110)
    setMeteors((prev) =>
      prev.map((m) => (m.id === id ? { id: Date.now() + Math.random(), x: 10 + Math.random() * 25, y: 15 + Math.random() * 35 } : m))
    )
  }

  const advanceSnowman = () => {
    const next = Math.min(4, snowmanStep + 1)
    setSnowmanStep(next)
    onPlayNote(440 + next * 95)
    if (next === 4) {
      setSnowmanBuilt(true)
      addJournalEntry({
        biomeId,
        biomeName: BiomeRegistry.get(biomeId).name,
        hour,
        weather,
        note: '⛄ 함박눈이 내리는 캠핑장에 당근 코와 빨간 목도리를 두른 눈사람을 완성했다!',
      })
    }
  }

  const conditionBadge =
    weather === 'rain'
      ? '☔ 비 오는 날 · 반딧불이 숨음 · 우중 특별 놀이 활성화'
      : weather === 'snow'
        ? '❄️ 눈 오는 날 · 설경 눈사람 & 눈송이 놀이 활성화'
        : weather === 'mist'
          ? '🌫️ 물안개 낀 날 · 안개 메아리 풍경 활성화'
          : isNight
            ? '🌙 맑은 별밤 · 야간 감성 놀이 활성화'
            : '☀️ 맑은 낮/노을 · 주간 자연 놀이 활성화'

  return (
    <aside className="activity-card glass-strong" id="activity-biome-game" aria-label="기상·시간 연동 힐링 놀이">
      <div className="activity-header">
        <div className="activity-title">
          {weather === 'rain' ? (
            <CloudRain size={17} color="#7dc8f5" />
          ) : weather === 'snow' ? (
            <Snowflake size={17} color="#d4f1ff" />
          ) : weather === 'mist' ? (
            <CloudFog size={17} color="#c5d6e0" />
          ) : biomeId === 'beach' ? (
            <Waves size={17} color="#74d4e0" />
          ) : biomeId === 'cloud-sea' ? (
            <Wind size={17} color="#a8d1ff" />
          ) : (
            <Sun size={17} color="#f5cf7a" />
          )}
          <span>{BiomeRegistry.get(biomeId).name} · 힐링 놀이</span>
        </div>
        <button type="button" className="close-btn" onClick={() => setActiveActivity(null)} aria-label="닫기">
          <X size={15} />
        </button>
      </div>

      <div className="sub-label" style={{ marginBottom: 10 }}>
        {conditionBadge}
      </div>

      {/* ================== WEATHER OVERRIDE 1: RAIN ================== */}
      {weather === 'rain' && (
        <>
          <div className="mini-tab-row">
            <button
              id="btn-rain-stroll"
              type="button"
              className={`mini-tab ${rainTab === 'raincoat' ? 'active' : ''}`}
              onClick={() => setRainTab('raincoat')}
            >
              💛 노란 우비 산책
            </button>
            <button
              type="button"
              className={`mini-tab ${rainTab === 'drum' ? 'active' : ''}`}
              onClick={() => setRainTab('drum')}
            >
              🥁 타프 빗방울 리듬
            </button>
          </div>

          {rainTab === 'raincoat' ? (
            <>
              <p className="activity-desc">
                비 오는 날엔 반딧불이가 나뭇잎 아래 숨고, 대신 <strong>노란 우비</strong>를 입고 첨벙첨벙 물웅덩이 발소리를 들으며 빗속 산책을 즐길 수 있어요!
              </p>
              <button
                id="btn-toggle-raincoat"
                type="button"
                className="act-btn primary"
                onClick={() => {
                  toggleRaincoat()
                  onPlayNote(523.25)
                }}
              >
                <span>{wearingRaincoat ? '💛 노란 우비 착용 중 (벗기)' : '💛 노란 우비 입고 빗속 걷기'}</span>
              </button>
            </>
          ) : (
            <>
              <p className="activity-desc">
                타프 위로 떨어지는 빗방울 소리에 맞춰 가볍게 리듬을 두드려 보세요. ({rainBeats}방울 합주)
              </p>
              <div className="chime-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                {RAIN_DRUM_NOTES.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    className="chime-bar"
                    onClick={() => {
                      onPlayNote(r.freq)
                      setRainBeats((n) => n + 1)
                    }}
                  >
                    <span>💧</span>
                    <small>{r.label}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* ================== WEATHER OVERRIDE 2: SNOW ================== */}
      {weather === 'snow' && (
        <>
          <div className="mini-tab-row">
            <button
              id="btn-snow-snowman"
              type="button"
              className={`mini-tab ${snowTab === 'snowman' ? 'active' : ''}`}
              onClick={() => setSnowTab('snowman')}
            >
              ⛄ 눈사람 만들기
            </button>
            <button
              type="button"
              className={`mini-tab ${snowTab === 'flakes' ? 'active' : ''}`}
              onClick={() => setSnowTab('flakes')}
            >
              ❄️ 눈송이 받기
            </button>
          </div>

          {snowTab === 'snowman' ? (
            <>
              <p className="activity-desc">
                눈 오는 날에만 만들 수 있어요! 4단계를 완성하면 <strong>캠핑장에 실제 3D 눈사람</strong>이 세워집니다.
              </p>
              <div className="meter-track">
                <div className="meter-fill" style={{ width: `${(snowmanStep / 4) * 100}%`, background: '#9ee0ff' }} />
              </div>
              {snowmanStep < 4 ? (
                <button id="btn-build-snowman" type="button" className="act-btn primary" onClick={advanceSnowman}>
                  <span>
                    ⛄ {snowmanStep + 1}/4 · {SNOWMAN_STEPS[snowmanStep]}
                  </span>
                </button>
              ) : (
                <div className="visitor-reply-box" style={{ textAlign: 'center' }}>
                  ⛄ 완성! 캠핑장 왼쪽에 당근 코 눈사람이 환하게 웃고 있어요!
                </div>
              )}
            </>
          ) : (
            <>
              <p className="activity-desc">
                하늘에서 춤추듯 내려오는 눈결정을 손바닥에 모아보세요. 모은 눈송이: <strong>{flakesCaught}개</strong>
              </p>
              <button
                type="button"
                className="act-btn primary"
                onClick={() => {
                  const n = flakesCaught + 1
                  setFlakesCaught(n)
                  onPlayNote(780 + (n % 5) * 95)
                  showToast(`❄️ 반짝이는 육각 눈결정을 손바닥에 받았습니다 (${n}개)`)
                }}
              >
                <span>❄️ 손바닥 펼쳐 눈송이 받기</span>
              </button>
            </>
          )}
        </>
      )}

      {/* ================== WEATHER OVERRIDE 3: MIST ================== */}
      {weather === 'mist' && (
        <>
          <p className="activity-desc">
            물안개가 자욱한 시간엔 안개 너머 울려오는 풍경 소리에 화답을 보내며 고요한 명상을 즐겨보세요. (화답 {mistEchoes}회)
          </p>
          <div className="chime-row">
            {CHIME_NOTES.map((c) => (
              <button
                key={c.label}
                type="button"
                className="chime-bar"
                onClick={() => {
                  onPlayNote(c.freq)
                  window.setTimeout(() => onPlayNote(c.freq * 1.5), 340)
                  setMistEchoes((n) => n + 1)
                }}
              >
                <span>🌫️</span>
                <small>{c.label}</small>
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================== CLEAR WEATHER: BIOME × DAY/NIGHT ================== */}
      {weather === 'clear' && biomeId === 'mountain' && (
        <>
          <div className="mini-tab-row">
            <button
              type="button"
              className={`mini-tab ${forestTab === 'primary' ? 'active' : ''}`}
              onClick={() => setForestTab('primary')}
            >
              {isNight ? '✨ 밤숲 반딧불이 병' : '💧 계곡 물수제비'}
            </button>
            <button
              type="button"
              className={`mini-tab ${forestTab === 'secondary' ? 'active' : ''}`}
              onClick={() => setForestTab('secondary')}
            >
              {isNight ? '💧 달빛 물수제비' : '🍀 네잎클로버 찾기'}
            </button>
          </div>

          {isNight && forestTab === 'primary' ? (
            <>
              <p className="activity-desc">
                맑은 숲속 밤에만 반딧불이가 나타납니다! 가볍게 터치해 유리병에 모아보세요. (<strong>{jarCount}마리</strong>)
              </p>
              <div className="mini-playfield forest-night">
                {fireflies.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className="firefly-dot"
                    style={{ left: `${f.x}%`, top: `${f.y}%` }}
                    onClick={() => catchFirefly(f.id)}
                    aria-label="반딧불이 모으기"
                  />
                ))}
              </div>
            </>
          ) : !isNight && forestTab === 'secondary' ? (
            <>
              <p className="activity-desc">
                햇살 좋은 숲속 풀밭에서 행운의 네잎클로버를 찾아보세요! 발견: <strong>{cloversFound}개</strong>
              </p>
              <div className="mini-playfield forest-night" style={{ background: 'linear-gradient(180deg,#3d6e4a,#294d34)' }}>
                <button
                  type="button"
                  className="meteor-btn"
                  style={{ left: `${cloverPos.x}%`, top: `${cloverPos.y}%` }}
                  onClick={pickClover}
                  aria-label="네잎클로버 채집"
                >
                  🍀
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="activity-desc">
                황금 물결에 맞출수록 돌멩이가 멀리 튕깁니다. 최고 기록: <strong>{bestScores.mountain ?? 0}회</strong>
              </p>
              <div className="meter-track">
                <div className="meter-sweet-zone" style={{ left: '38%', width: '24%' }} />
                <div className="gauge-needle" style={{ left: `${skipGauge}%` }} />
              </div>
              {lastSkips !== null && (
                <div className="visitor-reply-box" style={{ textAlign: 'center' }}>
                  방금 기록: <strong>{lastSkips}번</strong> 퐁당퐁당!
                </div>
              )}
              <button type="button" className="act-btn primary" onClick={throwPebble}>
                <span>물수제비 던지기</span>
              </button>
            </>
          )}
        </>
      )}

      {weather === 'clear' && biomeId === 'beach' && (
        <>
          <div className="mini-tab-row">
            <button
              id="btn-beach-fishing"
              type="button"
              className={`mini-tab ${beachTab === 'fishing' || isNight ? 'active' : ''}`}
              onClick={() => setBeachTab('fishing')}
            >
              {isNight ? '🎣 달빛 유리병 낚시' : '🎣 노을 파도 낚시'}
            </button>
            {!isNight && (
              <button
                id="btn-beach-kite"
                type="button"
                className={`mini-tab ${beachTab === 'kite' ? 'active' : ''}`}
                onClick={() => setBeachTab('kite')}
              >
                🪁 바닷바람 연날리기
              </button>
            )}
          </div>

          {beachTab === 'kite' && !isNight ? (
            <>
              <p className="activity-desc">
                낮·노을 바닷바람을 타고 연을 띄워보세요! 안정 비행: <strong>{Math.floor(kiteSeconds)}초</strong>
              </p>
              <div className="mini-playfield beach-sky">
                <div className="kite-wind-zone" />
                <div className="kite-sprite" style={{ bottom: `${kiteHeight}%` }}>
                  🪁
                </div>
              </div>
              <button
                type="button"
                className="act-btn primary"
                onPointerDown={() => {
                  setKiteHold(true)
                  onPlayNote(523.25)
                }}
                onPointerUp={() => setKiteHold(false)}
                onPointerLeave={() => setKiteHold(false)}
              >
                <span>{kiteHold ? '바닷바람을 타고 상승 중… 🪁' : '꾹 눌러서 연줄 당기기'}</span>
              </button>
            </>
          ) : (
            <>
              <p className="activity-desc">
                {isNight
                  ? '달빛이 비치는 밤바다로 낚싯줄을 던져 유리병 편지를 건져보세요.'
                  : '잔잔한 노을 바다에 찌를 던져 물고기나 따뜻한 유리병 편지를 만나보세요.'}
              </p>
              {lastCatch && (
                <div className="visitor-reply-box">
                  <strong>
                    {lastCatch.emoji} {lastCatch.name}
                  </strong>
                  <div style={{ marginTop: 4 }}>{lastCatch.note}</div>
                </div>
              )}
              <div className="activity-actions">
                {fishPhase === 'idle' && (
                  <button type="button" className="act-btn primary" onClick={castFishingLine}>
                    <span>바다로 낚싯줄 던지기</span>
                  </button>
                )}
                {fishPhase === 'waiting' && (
                  <button type="button" className="act-btn" disabled>
                    <span>🌊 파도 위 찌를 바라보는 중…</span>
                  </button>
                )}
                {fishPhase === 'bite' && (
                  <button type="button" className="act-btn primary" onClick={reelFishingLine}>
                    <span>✨ 찌가 까딱! 부드럽게 당기기</span>
                  </button>
                )}
                {lastCatch && (
                  <button
                    type="button"
                    className="act-btn"
                    onClick={() =>
                      addJournalEntry({
                        biomeId,
                        biomeName: BiomeRegistry.get(biomeId).name,
                        hour,
                        weather,
                        note: `${lastCatch.emoji} 해변 낚시에서 ${lastCatch.name}을(를) 만났다. ${lastCatch.note}`,
                      })
                    }
                  >
                    <span>캠핑 일지에 기록하기</span>
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}

      {weather === 'clear' && biomeId === 'cloud-sea' && (
        <>
          <p className="activity-desc">
            구름 바람에 흔들리는 크리스탈 풍경을 자유롭게 울려 하늘 멜로디를 연주해 보세요. ({chimeCount}음 연주)
          </p>
          <div className="chime-row">
            {CHIME_NOTES.map((c) => (
              <button
                key={c.label}
                type="button"
                className="chime-bar"
                onClick={() => {
                  onPlayNote(c.freq)
                  setChimeCount((n) => n + 1)
                }}
              >
                <span>🔔</span>
                <small>{c.label}</small>
              </button>
            ))}
          </div>
        </>
      )}

      {weather === 'clear' && biomeId === 'antarctica' && (
        <>
          <p className="activity-desc">
            {isNight
              ? `밤하늘 파동에 맞춰 터치하면 실제 3D 오로라 커튼이 더욱 찬란하게 춤춥니다! (활력 ${Math.round(auroraBoost * 100)}%)`
              : '남극의 밤(별밤)으로 시간을 맞추면 3D 오로라가 훨씬 찬란해집니다! 지금도 파동을 불어넣어 보세요.'}
          </p>
          <div className="meter-track">
            <div className="meter-sweet-zone" style={{ left: '36%', width: '28%' }} />
            <div className="gauge-needle" style={{ left: `${auroraPulse}%` }} />
          </div>
          <button type="button" className="act-btn primary" onClick={pulseAurora}>
            <span>✨ 오로라 물결 불어넣기</span>
          </button>
        </>
      )}

      {weather === 'clear' && biomeId === 'space' && (
        <>
          <p className="activity-desc">
            푸른 지구가 떠 있는 달 하늘을 스치는 별똥별을 터치해 행운 메시지를 모아보세요. (모은 별: <strong>{caughtStars}</strong>)
          </p>
          <div className="mini-playfield space-sky">
            {meteors.map((m) => (
              <button
                key={m.id}
                type="button"
                className="meteor-btn"
                style={{ left: `${m.x}%`, top: `${m.y}%` }}
                onClick={() => catchMeteor(m.id)}
                aria-label="별똥별 잡기"
              >
                🌠
              </button>
            ))}
          </div>
          {lastFortune && <div className="visitor-reply-box">“{lastFortune}”</div>}
        </>
      )}
    </aside>
  )
}
