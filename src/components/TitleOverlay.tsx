import { Compass } from 'lucide-react'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { useGameStore } from '../store/gameStore'

interface TitleOverlayProps {
  onStart: (biomeId: string) => void
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const setBiome = useGameStore((s) => s.setBiome)
  const biomes = BiomeRegistry.listAll()

  return (
    <div className="title-overlay" id="title-overlay">
      <header className="title-header">
        <div className="title-eyebrow">3D COZY WEB CAMPING SANDBOX</div>
        <h1 className="title-heading">CAMPORIA</h1>
        <p className="title-subtitle">
          복잡한 규칙 없이 캠핑장에 도착해 장비를 펼치고,
          <br />
          불멍·드립 커피·파도·별빛을 1인칭과 3인칭으로 천천히 음미해 보세요.
        </p>
      </header>

      <div className="title-bottom">
        <div className="title-biome-strip" role="radiogroup" aria-label="시작 캠핑장 선택">
          {biomes.map((b) => {
            const active = b.id === biomeId
            return (
              <button
                key={b.id}
                id={`title-biome-${b.id}`}
                type="button"
                className={`title-biome-card ${active ? 'active' : ''}`}
                onClick={() => setBiome(b.id)}
              >
                <span className="biome-tag">{b.badgeLabel}</span>
                <div className="biome-card-name">{b.name}</div>
                <div className="biome-card-sub">{b.subtitle}</div>
              </button>
            )
          })}
        </div>

        <button
          id="btn-enter-camp"
          type="button"
          className="btn-enter-camp"
          onClick={() => onStart(biomeId)}
        >
          <Compass size={20} />
          <span>캠핑장 도착하기</span>
        </button>
      </div>
    </div>
  )
}
