import { Compass, Smartphone, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { useAccountStore } from '../cloud/account'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { VISITOR_BY_BIOME } from '../engine/BiomeVisitorSystem'
import { AccountPanel } from './AccountPanel'
import { NoticeStrip } from './NoticeStrip'
import { COZY_MOMENTS_CATALOG, useGameStore } from '../store/gameStore'

interface TitleOverlayProps {
  onStart: (biomeId: string) => void
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  const biomeId = useGameStore((s) => s.biomeId)
  const setBiome = useGameStore((s) => s.setBiome)
  const journal = useGameStore((s) => s.journal)
  const discoveredConstellations = useGameStore((s) => s.discoveredConstellations)
  const accounts = useAccountStore((s) => s.enabled)
  const camper = useAccountStore((s) => s.name)
  const [accountOpen, setAccountOpen] = useState(false)
  const cozyMoments = useGameStore((s) => s.cozyMoments)
  const biomes = BiomeRegistry.listAll()

  const hasSavedJourney =
    journal.length > 0 || discoveredConstellations.length > 0 || cozyMoments.length > 0

  return (
    <div className="title-overlay" id="title-overlay">
      <header className="title-header">
        <div className="title-eyebrow">3D COZY WEB CAMPING SANDBOX</div>
        <h1 className="title-heading">CAMPORIA</h1>
        <p className="title-subtitle">
          복잡한 규칙 없이 캠핑장에 도착해 장비를 펼치고,{' '}
          <br />
          마법 불멍·드립 커피·자유롭게 거니는 동물 친구·별빛을 1인칭과 3인칭으로 천천히 음미해 보세요.
        </p>
        {hasSavedJourney && (
          <div className="title-progress-pill glass-panel">
            <span>📖 일지 {journal.length}</span>
            <span>·</span>
            <span>⭐ 별자리 {discoveredConstellations.length}/5</span>
            <span>·</span>
            <span>✨ 모멘트 {cozyMoments.length}/{COZY_MOMENTS_CATALOG.length}</span>
          </div>
        )}
        {accounts && (
          <button id="btn-title-account" type="button" className="title-account-btn glass-panel" onClick={() => setAccountOpen(true)}>
            {camper ? <UserRound size={15} /> : <Smartphone size={15} />}
            <span>{camper ? `${camper}님의 캠프` : '로그인하고 다른 기기에서 이어하기'}</span>
          </button>
        )}
        <NoticeStrip />
      </header>

      {accountOpen && (
        <div className="account-sheet" role="dialog" aria-modal="true" aria-label="내 캠프 계정">
          <div className="modal-card glass-strong" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 className="modal-title">내 캠프 계정</h2>
              <button type="button" className="close-btn" onClick={() => setAccountOpen(false)} aria-label="닫기">
                <X size={17} />
              </button>
            </div>
            <AccountPanel />
          </div>
        </div>
      )}

      <div className="title-bottom">
        <div className="title-biome-strip" role="radiogroup" aria-label="시작 캠핑장 선택">
          {biomes.map((b) => {
            const active = b.id === biomeId
            const resident = VISITOR_BY_BIOME[b.id]
            return (
              <button
                key={b.id}
                id={`title-biome-${b.id}`}
                type="button"
                className={`title-biome-card ${active ? 'active' : ''}`}
                onClick={() => setBiome(b.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="biome-tag">{b.badgeLabel}</span>
                  {resident && (
                    <span className="biome-resident-chip">
                      {resident.emoji} {resident.name}
                    </span>
                  )}
                </div>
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
