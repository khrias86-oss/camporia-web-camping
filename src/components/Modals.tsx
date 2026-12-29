import { readErrorLog } from '../diagnostics/errorLog'
import { AccountPanel } from './AccountPanel'
import { CopyReportButton } from './Notices'
import { Plus, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { useState } from 'react'
import { CONSTELLATIONS } from '../config/constellations'
import type { GraphicsQuality } from '../config/tuning'
import { BiomeRegistry, UPCOMING_BIOME_SLOTS } from '../engine/biomes/BiomeRegistry'
import { VISITOR_BY_BIOME } from '../engine/BiomeVisitorSystem'
import { WORLD_REWARD_META } from '../engine/WorldMiniGameSystem'
import {
  COZY_MOMENTS_CATALOG,
  getAnimalBondLevel,
  getAnimalBondTitle,
  useGameStore,
  type AudioVolumes,
  type WorldRewardId,
} from '../store/gameStore'
import { useProgressStore } from '../store/progressStore'

const AUDIO_LABELS: Array<{ key: keyof AudioVolumes; label: string }> = [
  { key: 'master', label: '전체 볼륨' },
  { key: 'wind', label: '산들바람 · 숲' },
  { key: 'water', label: '파도 · 계곡물' },
  { key: 'fire', label: '타닥타닥 장작불' },
  { key: 'rain', label: '우중 빗소리 · 눈바람' },
  { key: 'wildlife', label: '산새 · 귀뚜라미' },
  { key: 'melody', label: '어쿠스틱 멜로디' },
]

export function Modals() {
  const faults = readErrorLog().length
  const activeModal = useGameStore((s) => s.activeModal)
  const biomeId = useGameStore((s) => s.biomeId)
  const audioVolumes = useGameStore((s) => s.audioVolumes)
  const audioMuted = useGameStore((s) => s.audioMuted)
  const journal = useGameStore((s) => s.journal)
  const animalBonds = useGameStore((s) => s.animalBonds)
  const animalGiftsClaimed = useGameStore((s) => s.animalGiftsClaimed)
  const discoveredConstellations = useGameStore((s) => s.discoveredConstellations)
  const cozyMoments = useGameStore((s) => s.cozyMoments)
  const worldRewards = useGameStore((s) => s.worldRewards)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)
  const quality = useGameStore((s) => s.quality)
  const headBobEnabled = useGameStore((s) => s.headBobEnabled)
  const motionBlurEnabled = useGameStore((s) => s.motionBlurEnabled)
  const autoTimeCycle = useGameStore((s) => s.autoTimeCycle)
  const fps = useGameStore((s) => s.fps)

  const setActiveModal = useGameStore((s) => s.setActiveModal)
  const setBiome = useGameStore((s) => s.setBiome)
  const setAudioVolume = useGameStore((s) => s.setAudioVolume)
  const toggleMute = useGameStore((s) => s.toggleMute)
  const addJournalEntry = useGameStore((s) => s.addJournalEntry)
  const deleteJournalEntry = useGameStore((s) => s.deleteJournalEntry)
  const setQuality = useGameStore((s) => s.setQuality)
  const setHeadBobEnabled = useGameStore((s) => s.setHeadBobEnabled)
  const setMotionBlurEnabled = useGameStore((s) => s.setMotionBlurEnabled)
  const toggleAutoTimeCycle = useGameStore((s) => s.toggleAutoTimeCycle)
  const resetAllProgress = useGameStore((s) => s.resetAllProgress)

  const [newNote, setNewNote] = useState('')
  const [journalTab, setJournalTab] = useState<'notes' | 'animals' | 'moments'>('notes')
  const [confirmReset, setConfirmReset] = useState(false)

  if (!activeModal) return null

  const allBiomes = BiomeRegistry.listAll()
  const realBiomes = allBiomes.filter((b) => b.category === 'real')
  const fantasyBiomes = allBiomes.filter((b) => b.category === 'fantasy')
  const unlockedSouvenirs = Array.from(
    new Set(Object.values(worldRewards).flat())
  ) as WorldRewardId[]

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) setActiveModal(null)
      }}
    >
      {/* 1. Map Selector Modal */}
      {activeModal === 'maps' && (
        <div className="modal-card glass-strong" id="modal-maps">
          <div className="modal-header">
            <h2 className="modal-title">캠핑장 선택</h2>
            <button type="button" className="close-btn" onClick={() => setActiveModal(null)} aria-label="닫기">
              <X size={17} />
            </button>
          </div>

          <div className="modal-section-label">기본 자연 캠핑장</div>
          <div className="biome-grid">
            {realBiomes.map((b) => {
              const resident = VISITOR_BY_BIOME[b.id]
              return (
                <button
                  key={b.id}
                  id={`map-option-${b.id}`}
                  type="button"
                  className={`biome-option ${b.id === biomeId ? 'current' : ''}`}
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
                  <p className="biome-option-desc">{b.description}</p>
                </button>
              )
            })}
          </div>

          <div className="modal-section-label">비현실 확장 바이옴 (BiomePlugin 아키텍처)</div>
          <div className="biome-grid">
            {fantasyBiomes.map((b) => {
              const resident = VISITOR_BY_BIOME[b.id]
              return (
                <button
                  key={b.id}
                  id={`map-option-${b.id}`}
                  type="button"
                  className={`biome-option ${b.id === biomeId ? 'current' : ''}`}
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
                  <p className="biome-option-desc">{b.description}</p>
                </button>
              )
            })}
            {UPCOMING_BIOME_SLOTS.map((slot) => (
              <button key={slot.id} type="button" className="biome-option" disabled>
                <span className="biome-tag">{slot.badgeLabel}</span>
                <div className="biome-card-name">{slot.name}</div>
                <div className="biome-card-sub">{slot.subtitle}</div>
                <p className="biome-option-desc">{slot.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. ASMR Audio Mixer Modal */}
      {activeModal === 'mixer' && (
        <div className="modal-card glass-strong" id="modal-mixer" style={{ maxWidth: 500 }}>
          <div className="modal-header">
            <h2 className="modal-title">자연음 ASMR 믹서</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="pill-btn glass-panel" onClick={toggleMute} style={{ height: 34 }}>
                {audioMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>{audioMuted ? '음소거 해제' : '음소거'}</span>
              </button>
              <button type="button" className="close-btn" onClick={() => setActiveModal(null)} aria-label="닫기">
                <X size={17} />
              </button>
            </div>
          </div>

          <p className="activity-desc">
            Web Audio 엔진이 실시간으로 합성하는 자연음입니다. 날씨와 바이옴, 걸음걸이까지 연동되어 나만의 힐링 사운드를 조합합니다.
          </p>

          <div>
            {AUDIO_LABELS.map(({ key, label }) => (
              <div key={key} className="mixer-row">
                <span>{label}</span>
                <input
                  type="range"
                  className="mixer-slider"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioVolumes[key]}
                  onChange={(e) => setAudioVolume(key, Number(e.target.value))}
                />
                <span style={{ textAlign: 'right', fontSize: 12, color: 'var(--text-secondary)' }}>
                  {Math.round(audioVolumes[key] * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Camping Journal & Collection Gallery Modal */}
      {activeModal === 'journal' && (
        <div className="modal-card glass-strong" id="modal-journal">
          <div className="modal-header">
            <h2 className="modal-title">캠핑 일지 & 도감</h2>
            <button type="button" className="close-btn" onClick={() => setActiveModal(null)} aria-label="닫기">
              <X size={17} />
            </button>
          </div>

          <div className="mini-tab-row" style={{ marginBottom: 16 }}>
            <button
              type="button"
              className={`mini-tab ${journalTab === 'notes' ? 'active' : ''}`}
              onClick={() => setJournalTab('notes')}
            >
              📖 캠핑 일지 ({journal.length})
            </button>
            <button
              id="tab-journal-animals"
              type="button"
              className={`mini-tab ${journalTab === 'animals' ? 'active' : ''}`}
              onClick={() => setJournalTab('animals')}
            >
              🐾 동물 친구 & 선물 ({animalGiftsClaimed.length}/{allBiomes.length})
            </button>
            <button
              id="tab-journal-moments"
              type="button"
              className={`mini-tab ${journalTab === 'moments' ? 'active' : ''}`}
              onClick={() => setJournalTab('moments')}
            >
              ✨ 모멘트 · 오브제 ({unlockedSouvenirs.length})
            </button>
          </div>

          {journalTab === 'notes' && (
            <>
              <div className="journal-input-row">
                <input
                  type="text"
                  className="journal-input"
                  placeholder="지금 이 캠핑장의 기분을 한 줄로 남겨보세요..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
                <button
                  type="button"
                  className="pill-btn active"
                  onClick={() => {
                    if (!newNote.trim()) return
                    addJournalEntry({
                      biomeId,
                      biomeName: BiomeRegistry.get(biomeId).name,
                      hour,
                      weather,
                      note: newNote.trim(),
                    })
                    setNewNote('')
                  }}
                >
                  <Plus size={15} />
                  <span>기록</span>
                </button>
              </div>

              {journal.length === 0 ? (
                <p className="activity-desc" style={{ textAlign: 'center', padding: '28px 0' }}>
                  아직 기록된 순간이 없습니다. 포토 모드(P)로 사진을 찍거나 위에서 오늘의 캠핑 메모를 남겨보세요.
                </p>
              ) : (
                <div className="journal-grid">
                  {journal.map((item) => (
                    <article key={item.id} className="journal-card">
                      {item.imageDataUrl && (
                        <img src={item.imageDataUrl} alt={item.biomeName} className="journal-img" />
                      )}
                      <div className="journal-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="journal-meta">
                            {item.biomeName} · {item.createdAt}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteJournalEntry(item.id)}
                            title="기록 삭제"
                            style={{ opacity: 0.65 }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <p className="journal-note">{item.note}</p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {journalTab === 'animals' && (
            <div className="collection-grid">
              {allBiomes.map((b) => {
                const v = VISITOR_BY_BIOME[b.id]
                if (!v) return null
                const pts = animalBonds[b.id] ?? 0
                const lvl = getAnimalBondLevel(pts)
                const hasGift = animalGiftsClaimed.includes(b.id)
                return (
                  <div key={b.id} className="collection-card">
                    <div className="collection-top">
                      <span style={{ fontSize: 24 }}>{v.emoji}</span>
                      <div style={{ flex: 1 }}>
                        <div className="biome-card-name">
                          {v.name} · {v.species}
                        </div>
                        <div className="biome-card-sub">
                          {b.name} · Lv.{lvl} {getAnimalBondTitle(lvl)}
                        </div>
                      </div>
                      {b.id !== biomeId && (
                        <button
                          type="button"
                          className="dock-action-btn"
                          style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                          onClick={() => setBiome(b.id)}
                        >
                          만나러 가기
                        </button>
                      )}
                    </div>
                    <div className="bond-bar-track" style={{ margin: '8px 0' }}>
                      <div className="bond-bar-fill" style={{ width: `${pts}%` }} />
                    </div>
                    <div className="keepsake-hint" style={{ marginTop: 4 }}>
                      {hasGift
                        ? `${v.keepsake.emoji} [${v.keepsake.name}] — ${v.keepsake.story}`
                        : `🔒 Lv.3 보답 선물: ${v.keepsake.emoji} ${v.keepsake.name}`}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {journalTab === 'moments' && (
            <>
              <div className="modal-section-label">
                인터랙티브 캠핑 추억 오브제 ({unlockedSouvenirs.length}/{Object.keys(WORLD_REWARD_META).length})
              </div>
              <div className="collection-grid" style={{ marginBottom: 14 }}>
                {(Object.keys(WORLD_REWARD_META) as WorldRewardId[]).map((rid) => {
                  const meta = WORLD_REWARD_META[rid]
                  const unlocked = unlockedSouvenirs.includes(rid)
                  return (
                    <div key={rid} className={`moment-badge ${unlocked ? 'unlocked' : ''}`}>
                      <span style={{ fontSize: 20 }}>{unlocked ? meta.emoji : '🔒'}</span>
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700 }}>{meta.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {unlocked ? meta.hint : '월드 놀이 완성 시 캠핑장에 배치'}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="modal-section-label">
                감성 모멘트 스탬프 ({cozyMoments.length}/{COZY_MOMENTS_CATALOG.length})
              </div>
              <div className="collection-grid" style={{ marginBottom: 14 }}>
                {COZY_MOMENTS_CATALOG.map((m) => {
                  const unlocked = cozyMoments.includes(m.id)
                  return (
                    <div key={m.id} className={`moment-badge ${unlocked ? 'unlocked' : ''}`}>
                      <span style={{ fontSize: 20 }}>{unlocked ? m.emoji : '❔'}</span>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{m.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{m.desc}</div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="modal-section-label">
                발견한 밤하늘 별자리 ({discoveredConstellations.length}/{CONSTELLATIONS.length})
              </div>
              <div className="constellation-grid">
                {CONSTELLATIONS.map((c) => {
                  const found = discoveredConstellations.includes(c.id)
                  return (
                    <div key={c.id} className={`const-chip ${found ? 'found' : ''}`}>
                      <span>{found ? '⭐' : '✦'}</span>
                      <span>
                        {c.name} ({c.latin})
                      </span>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* 4. Settings & Controls Modal */}
      {activeModal === 'settings' && (
        <div className="modal-card glass-strong" id="modal-settings" style={{ maxWidth: 500 }}>
          <div className="modal-header">
            <h2 className="modal-title">설정 및 조작법</h2>
            <button type="button" className="close-btn" onClick={() => setActiveModal(null)} aria-label="닫기">
              <X size={17} />
            </button>
          </div>

          <AccountPanel />

          <div className="modal-section-label">그래픽 & 편안함</div>
          <div className="activity-actions" style={{ marginBottom: 18 }}>
            <div className="act-btn" style={{ cursor: 'default' }}>
              <span>그래픽 품질 (현재 {fps} FPS)</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['high', 'standard', 'low'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={`dock-action-btn ${quality === q ? 'primary' : ''}`}
                    style={{ height: 38, padding: '0 12px' }}
                    onClick={() => setQuality(q)}
                  >
                    {q === 'high' ? '높음' : q === 'standard' ? '표준' : '절전'}
                  </button>
                ))}
              </div>
            </div>

            <button type="button" className="act-btn" onClick={toggleAutoTimeCycle}>
              <span>시간 자동 흐름 (낮 ↔ 밤)</span>
              <span>{autoTimeCycle ? '켜짐' : '고정'}</span>
            </button>

            <button type="button" className="act-btn" onClick={() => setHeadBobEnabled(!headBobEnabled)}>
              <span>1인칭 걸음 흔들림 (멀미 민감 시 끄기 권장)</span>
              <span>{headBobEnabled ? '켜짐' : '꺼짐'}</span>
            </button>

            <button type="button" className="act-btn" onClick={() => setMotionBlurEnabled(!motionBlurEnabled)}>
              <span>모션 블러 (시점을 빠르게 돌릴 때 잔상)</span>
              <span>{motionBlurEnabled ? '켜짐' : '꺼짐'}</span>
            </button>
          </div>

          <div className="modal-section-label">키보드 · 마우스 · 터치 조작법</div>
          <p className="activity-desc" style={{ marginBottom: 14 }}>
            <strong>WASD / 방향키 / 지면 클릭 / 좌하단 조이스틱</strong> 이동 (Shift 달리기) ·{' '}
            <strong>드래그</strong> 시점 회전 · <strong>휠 / 두 손가락 핀치</strong> 줌
            <br />
            <strong>1~9, 0</strong> 장비 선택 · <strong>좌클릭</strong> 펼치기/상호작용 ·{' '}
            <strong>우클릭 / 길게 누르기</strong> 장비 수납 · <strong>R</strong> 회전
            <br />
            <strong>E / 동물 클릭</strong> 동물 친구 교감 & 주변 장비 사용 · <strong>V</strong> 1인칭/3인칭 전환 ·{' '}
            <strong>P</strong> 포토 모드 · <strong>M</strong> 음소거
          </p>

          <div className="modal-section-label">문제가 생겼나요?</div>
          <div className="act-btn" style={{ cursor: 'default', marginBottom: 14 }}>
            <span>
              {faults === 0 ? '기록된 오류가 없어요' : `이 기기에 오류 ${faults}건이 기록돼 있어요`}
              <small style={{ display: 'block', opacity: 0.8, fontSize: 12 }}>기록은 이 기기에만 남고, 복사해야만 밖으로 나가요</small>
            </span>
            <CopyReportButton className="dock-action-btn" />
          </div>

          <button
            id="btn-reset-progress"
            type="button"
            className="act-btn"
            style={{ color: '#ffb3a7' }}
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                return
              }
              resetAllProgress()
              useProgressStore.getState().reset()
              setConfirmReset(false)
            }}
          >
            <span>
              {confirmReset
                ? '정말 모든 캠핑 기록·장비·친밀도를 초기화할까요? (다시 클릭)'
                : '처음부터 다시 시작 (저장 데이터 초기화)'}
            </span>
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
