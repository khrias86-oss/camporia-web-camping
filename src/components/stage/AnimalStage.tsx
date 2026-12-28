import { useState } from 'react'
import { BiomeRegistry } from '../../engine/biomes/BiomeRegistry'
import { generateVisitorDialogue, SNACK_CATALOG, VISITOR_BY_BIOME, type DialogueTopic } from '../../engine/BiomeVisitorSystem'
import { useEngine } from '../../engine/EngineContext'
import { getAnimalBondLevel, getAnimalBondTitle, useGameStore, type AnimalBehaviorMode } from '../../store/gameStore'
import { Stage, type StageChip } from './Stage'

const TOPICS: Array<{ id: DialogueTopic; label: string }> = [
  { id: 'scenery', label: '풍경 이야기' },
  { id: 'mood', label: '기분 묻기' },
  { id: 'secret', label: '비밀 이야기' },
]
const BEHAVIORS: Array<{ id: AnimalBehaviorMode; label: string }> = [
  { id: 'patrol', label: '자유롭게 산책' },
  { id: 'follow', label: '나랑 같이 걷기' },
  { id: 'rest', label: '불 옆에서 쉬기' },
]

export function AnimalStage() {
  const engine = useEngine()
  const biomeId = useGameStore((s) => s.biomeId)
  const points = useGameStore((s) => s.animalBonds[s.biomeId] ?? 0)
  const status = useGameStore((s) => s.animalStatusLabel)
  const behavior = useGameStore((s) => s.animalBehavior)
  const claimed = useGameStore((s) => s.animalGiftsClaimed.includes(s.biomeId))
  const close = useGameStore((s) => s.animalFocusMode)
  const s = useGameStore.getState
  const who = VISITOR_BY_BIOME[biomeId] ?? VISITOR_BY_BIOME.mountain
  const level = getAnimalBondLevel(points)
  const [line, setLine] = useState<string>(who.greetings[0])

  const pet = () => {
    const res = engine.current?.petAnimal()
    if (res) setLine(res.reply)
  }

  const chips: StageChip[] = [
    { id: 'pet', icon: '🤚', label: '쓰다듬기', onPress: pet },
    {
      id: 'snack',
      icon: '🍪',
      label: '간식',
      tray: (
        <div className="tray-row">
          {who.snackOptions.map((id) => {
            const snack = SNACK_CATALOG[id]
            const favorite = id === who.favoriteSnack
            return (
              <button
                key={id}
                id={`btn-snack-${id}`}
                type="button"
                className="tray-orb"
                title={snack.desc}
                onClick={() => {
                  engine.current?.feedAnimal(id)
                  setLine(favorite ? who.favoriteReply : who.likedReply)
                }}
              >
                <i className="emoji">{snack.emoji}</i>
                {snack.name}
                {favorite && level >= 2 && <em>최애</em>}
              </button>
            )
          })}
        </div>
      ),
    },
    {
      id: 'talk',
      icon: '💬',
      label: '대화',
      tray: (
        <div className="tray-row">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              id={`btn-talk-${t.id}`}
              type="button"
              className="tray-pill"
              onClick={() => {
                engine.current?.celebrateVisitor()
                const { weather, hour, fireColorMode, wearingRaincoat, snowmanBuilt } = s()
                setLine(
                  generateVisitorDialogue({ biomeId, topic: t.id, weather, hour, fireColorMode, bondLevel: level, wearingRaincoat, snowmanBuilt })
                )
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      ),
    },
    {
      id: 'behavior',
      icon: '🐾',
      label: '함께',
      tray: (
        <div className="tray-row">
          {BEHAVIORS.map((b) => (
            <button
              key={b.id}
              id={`btn-animal-mode-${b.id}`}
              type="button"
              className={`tray-pill ${behavior === b.id ? 'active' : ''}`}
              onClick={() => engine.current?.setAnimalBehaviorMode(b.id)}
            >
              {b.label}
            </button>
          ))}
        </div>
      ),
    },
    { id: 'near', icon: '🔍', label: close ? '멀리 보기' : '가까이', active: close, onPress: () => s().setAnimalFocusMode(!close) },
  ]
  if (level >= 3 && !claimed) {
    chips.unshift({
      id: 'gift',
      icon: '🎁',
      label: '선물 받기',
      active: true,
      onPress: () => {
        const { keepsake } = who
        if (!s().claimAnimalGift(biomeId, keepsake.name, keepsake.emoji)) return
        engine.current?.audio.playBondLevelUp()
        engine.current?.celebrateVisitor()
        setLine(`우리 우정의 증표야! ${keepsake.emoji} ${keepsake.name} — ${keepsake.story}`)
        const { hour, weather } = s()
        s().addJournalEntry({
          biomeId,
          biomeName: BiomeRegistry.get(biomeId).name,
          hour,
          weather,
          note: `${keepsake.emoji} ${who.name}에게 [${keepsake.name}] 선물을 받았다!`,
        })
      },
    })
  }

  return (
    <Stage
      id="activity-visitor"
      label="동물 친구"
      caption={`“${line}”`}
      onClose={() => s().setActiveActivity(null)}
      chips={chips}
      tapToggles={false}
    >
      <div className="friend-tag">
        <span className="friend-face">{who.emoji}</span>
        <div>
          <b>{who.name}</b> <small>{status}</small>
          <div className="friend-bond" title={`친밀도 ${points}/100`}>
            <i style={{ width: `${points}%` }} />
          </div>
          <small>
            Lv.{level} {getAnimalBondTitle(level)}
            {level < 3 && ' · Lv.3에 선물'}
          </small>
        </div>
      </div>
    </Stage>
  )
}
