import { useEffect, useState } from 'react'
import { BiomeRegistry } from '../../engine/biomes/BiomeRegistry'
import { useEngine } from '../../engine/EngineContext'
import { emitCampEvent } from '../../game/campEvents'
import { useGameStore, type PuppetId, type TentPose } from '../../store/gameStore'
import { BookReader } from './BookReader'
import { Stage, type StageChip } from './Stage'

const PUPPETS: Array<{ id: PuppetId; emoji: string; label: string }> = [
  { id: 'rabbit', emoji: '🐇', label: '토끼' },
  { id: 'bird', emoji: '🕊️', label: '새' },
  { id: 'fox', emoji: '🦊', label: '여우' },
  { id: 'snail', emoji: '🐌', label: '달팽이' },
  { id: 'whale', emoji: '🐋', label: '고래' },
]

const NAPS = [
  { hour: 6.2, emoji: '🌅', label: '새벽까지', wake: '새벽 햇살이 텐트를 물들이고 있어요' },
  { hour: 12.5, emoji: '☀️', label: '한낮까지', wake: '늘어지게 잤더니 해가 높이 떴어요' },
  { hour: 18, emoji: '🌇', label: '노을까지', wake: '눈을 뜨니 바깥이 온통 주황빛이에요' },
  { hour: 22.6, emoji: '🌌', label: '별밤까지', wake: '별이 가득한 밤이 기다리고 있었어요' },
]

const LIGHTS = ['꺼짐', '은은하게', '환하게'] as const

const CAPTIONS: Record<TentPose, string> = {
  door: '화면을 밀어 바깥을 내다보세요',
  lie: '침낭에 누웠어요. 천천히 둘러보세요',
  read: '랜턴 아래에서 책장을 넘겨 보세요',
  shadow: '벽을 문질러 그림자를 움직여 보세요',
}

export function TentStage() {
  const engine = useEngine()
  const pose = useGameStore((s) => s.tentPose)
  const light = useGameStore((s) => s.tentLight)
  const roofOpen = useGameStore((s) => s.tentRoofOpen)
  const puppet = useGameStore((s) => s.puppet)
  const weather = useGameStore((s) => s.weather)
  const biomeId = useGameStore((s) => s.biomeId)
  const s = useGameStore.getState
  const [nap, setNap] = useState<(typeof NAPS)[number] | null>(null)
  const [note, setNote] = useState('')
  const [played] = useState(() => new Set<PuppetId>())

  const take = (next: TentPose) => {
    s().setTentPose(pose === next ? 'door' : next)
    if (next === 'lie' && pose !== 'lie') emitCampEvent({ type: 'sky_gazed' })
    if (next === 'shadow' && pose !== 'shadow') {
      if (light === 0) s().setTentLight(1)
      playPuppet(puppet)
    }
    if (next !== 'lie' && roofOpen) s().toggleTentRoof()
  }
  const playPuppet = (id: PuppetId) => {
    s().setPuppet(id)
    if (played.has(id)) return
    played.add(id)
    emitCampEvent({ type: 'shadow_played' })
  }

  useEffect(() => {
    if (!nap) return
    // Eyes close, the hours pass, eyes open
    const pass = window.setTimeout(() => s().setHour(nap.hour), 2000)
    const wake = window.setTimeout(() => {
      s().showToast(`${nap.emoji} ${nap.wake}`)
      setNap(null)
    }, 5200)
    return () => {
      window.clearTimeout(pass)
      window.clearTimeout(wake)
    }
  }, [nap, s])

  const chips: StageChip[] = [
    { id: 'lie', icon: '🛌', label: '눕멍', active: pose === 'lie', onPress: () => take('lie') },
    { id: 'read', icon: '📖', label: '책 읽기', active: pose === 'read', onPress: () => take('read') },
    { id: 'shadow', icon: '🐇', label: '그림자', active: pose === 'shadow', onPress: () => take('shadow') },
    {
      id: 'sleep',
      icon: '😴',
      label: '잠자기',
      tray: (
        <div className="tray-row">
          {NAPS.map((n) => (
            <button key={n.hour} id={`btn-nap-${Math.floor(n.hour)}`} type="button" className="tray-pill" onClick={() => setNap(n)}>
              {n.emoji} {n.label}
            </button>
          ))}
        </div>
      ),
    },
    {
      id: 'light',
      icon: '🏮',
      label: LIGHTS[light],
      onPress: () => {
        s().setTentLight(((light + 1) % 3) as 0 | 1 | 2)
        engine.current?.audio.playNote(392 + light * 130, 0.5)
      },
    },
  ]
  if (pose === 'lie') {
    chips.splice(1, 0, {
      id: 'roof',
      icon: '🌌',
      label: roofOpen ? '천창 닫기' : '천창 열기',
      active: roofOpen,
      onPress: () => {
        s().toggleTentRoof()
        if (!roofOpen) engine.current?.lookUp()
      },
    })
  }
  if (biomeId !== 'space') {
    chips.push({
      id: 'rain',
      icon: '🌧️',
      label: weather === 'rain' ? '비 그치기' : '빗소리',
      active: weather === 'rain',
      onPress: () => s().setWeather(weather === 'rain' ? 'clear' : 'rain'),
    })
  }
  chips.push(
    {
      id: 'diary',
      icon: '✏️',
      label: '일기',
      tray: (
        <form
          className="tray-note"
          onSubmit={(e) => {
            e.preventDefault()
            if (!note.trim()) return
            s().addJournalEntry({
              biomeId,
              biomeName: BiomeRegistry.get(biomeId).name,
              hour: s().hour,
              weather,
              note: `✏️ ${note.trim()}`,
            })
            setNote('')
          }}
        >
          <textarea value={note} maxLength={160} rows={2} placeholder="오늘 가장 좋았던 순간은…" aria-label="텐트 일기" onChange={(e) => setNote(e.target.value)} />
          <button type="submit" className="tray-pill" disabled={!note.trim()}>
            남기기
          </button>
        </form>
      ),
    },
    { id: 'pack', icon: '🎒', label: '수납', onPress: () => engine.current?.packGearByType('tent') }
  )

  return (
    <>
      <Stage
        id="activity-tent"
        label="텐트 안"
        caption={CAPTIONS[pose]}
        closeLabel="텐트 나가기"
        onClose={() => s().exitTent()}
        chips={chips}
        tapToggles={pose === 'lie' || pose === 'door'}
        quiet={!!nap}
        action={
          pose === 'shadow' ? (
            <div className="tray-row bare">
              {PUPPETS.map((p) => (
                <button
                  key={p.id}
                  id={`btn-puppet-${p.id}`}
                  type="button"
                  aria-label={p.label}
                  className={`tray-orb ${puppet === p.id ? 'active' : ''}`}
                  onClick={() => playPuppet(p.id)}
                >
                  <i className="emoji">{p.emoji}</i>
                  {p.label}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />
      {pose === 'read' && !nap && <BookReader />}
      {nap && (
        <div className="eyelids" role="status">
          <i />
          <i />
          <span>새근새근…</span>
        </div>
      )}
    </>
  )
}
