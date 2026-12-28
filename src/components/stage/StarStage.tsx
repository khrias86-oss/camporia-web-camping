import { useState } from 'react'
import { CONSTELLATIONS } from '../../config/constellations'
import { BiomeRegistry } from '../../engine/biomes/BiomeRegistry'
import { useEngine } from '../../engine/EngineContext'
import { useGameStore } from '../../store/gameStore'
import { josa } from '../../utils/korean'
import { Stage, type StageChip } from './Stage'

export function StarStage() {
  const engine = useEngine()
  const found = useGameStore((s) => s.discoveredConstellations)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [wish, setWish] = useState('')
  const s = useGameStore.getState
  const picked = CONSTELLATIONS.find((c) => c.id === pickedId)

  const chips: StageChip[] = CONSTELLATIONS.map((c) => {
    const known = found.includes(c.id)
    return {
      id: `const-${c.id}`,
      icon: known ? '⭐' : '✦',
      label: c.name,
      active: pickedId === c.id,
      onPress: () => {
        setPickedId(c.id)
        const { hour } = s()
        if (hour > 5 && hour < 20) s().setHour(22.8)
        engine.current?.aimSkyAt(c.lookYaw, c.lookPitch)
        s().discoverConstellation(c.id, c.name)
        engine.current?.audio.playNote(known ? 659.25 : 880)
      },
    }
  })
  chips.push({
    id: 'wish',
    icon: '✏️',
    label: '한 줄 소원',
    tray: (
      <form
        className="tray-note"
        onSubmit={(e) => {
          e.preventDefault()
          const note = wish.trim() || (picked ? `${josa(picked.name, '이', '가')} 반짝이는 밤하늘을 오래 바라보았다.` : '이름 모를 별 하나를 오래 바라보았다.')
          const { biomeId, hour, weather } = s()
          s().addJournalEntry({ biomeId, biomeName: BiomeRegistry.get(biomeId).name, hour, weather, note: `✨ ${note}` })
          setWish('')
        }}
      >
        <textarea value={wish} maxLength={120} rows={1} placeholder="별빛 아래 한 줄 소원…" aria-label="소원" onChange={(e) => setWish(e.target.value)} />
        <button type="submit" className="tray-pill">
          남기기
        </button>
      </form>
    ),
  })

  return (
    <Stage
      id="activity-stargaze"
      label="별자리"
      caption={
        picked ? (
          <>
            <b>{picked.name}</b> {picked.story}
          </>
        ) : (
          `별자리를 고르면 하늘이 그쪽을 비춰요 · ${found.length}/${CONSTELLATIONS.length}`
        )
      }
      onClose={() => s().setActiveActivity(null)}
      chips={chips}
      tapToggles
    />
  )
}
