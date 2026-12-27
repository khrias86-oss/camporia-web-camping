import { Plus, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { useState } from 'react'
import type { GraphicsQuality } from '../config/tuning'
import { BiomeRegistry, UPCOMING_BIOME_SLOTS } from '../engine/biomes/BiomeRegistry'
import { useGameStore, type AudioVolumes } from '../store/gameStore'

const AUDIO_LABELS: Array<{ key: keyof AudioVolumes; label: string }> = [
  { key: 'master', label: '전체 볼륨' },
  { key: 'wind', label: '산들바람 · 숲' },
  { key: 'water', label: '파도 · 계곡물' },
  { key: 'fire', label: '타닥타닥 장작불' },
  { key: 'rain', label: '우중 빗소리' },
  { key: 'wildlife', label: '산새 · 귀뚜라미' },
  { key: 'melody', label: '어쿠스틱 멜로디' },
]

export function Modals() {
  const activeModal = useGameStore((s) => s.activeModal)
  const biomeId = useGameStore((s) => s.biomeId)
  const audioVolumes = useGameStore((s) => s.audioVolumes)
  const audioMuted = useGameStore((s) => s.audioMuted)
  const journal = useGameStore((s) => s.journal)
  const hour = useGameStore((s) => s.hour)
  const weather = useGameStore((s) => s.weather)
  const quality = useGameStore((s) => s.quality)
  const headBobEnabled = useGameStore((s) => s.headBobEnabled)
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
  const toggleAutoTimeCycle = useGameStore((s) => s.toggleAutoTimeCycle)

  const [newNote, setNewNote] = useState('')

  if (!activeModal) return null

  const allBiomes = BiomeRegistry.listAll()
  const realBiomes = allBiomes.filter((b) => b.category === 'real')
  const fantasyBiomes = allBiomes.filter((b) => b.category === 'fantasy')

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
            {realBiomes.map((b) => (
              <button
                key={b.id}
                id={`map-option-${b.id}`}
                type="button"
                className={`biome-option ${b.id === biomeId ? 'current' : ''}`}
                onClick={() => setBiome(b.id)}
              >
                <span className="biome-tag">{b.badgeLabel}</span>
                <div className="biome-card-name">{b.name}</div>
                <div className="biome-card-sub">{b.subtitle}</div>
                <p className="biome-option-desc">{b.description}</p>
              </button>
            ))}
          </div>

          <div className="modal-section-label">비현실 확장 바이옴 (BiomePlugin 아키텍처)</div>
          <div className="biome-grid">
            {fantasyBiomes.map((b) => (
              <button
                key={b.id}
                id={`map-option-${b.id}`}
                type="button"
                className={`biome-option ${b.id === biomeId ? 'current' : ''}`}
                onClick={() => setBiome(b.id)}
              >
                <span className="biome-tag">{b.badgeLabel}</span>
                <div className="biome-card-name">{b.name}</div>
                <div className="biome-card-sub">{b.subtitle}</div>
                <p className="biome-option-desc">{b.description}</p>
              </button>
            ))}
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
            Web Audio 엔진이 실시간으로 합성하는 자연음입니다. 원하는 비율로 나만의 힐링 사운드를 조합하세요.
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

      {/* 3. Camping Journal Modal */}
      {activeModal === 'journal' && (
        <div className="modal-card glass-strong" id="modal-journal">
          <div className="modal-header">
            <h2 className="modal-title">캠핑 일지 ({journal.length})</h2>
            <button type="button" className="close-btn" onClick={() => setActiveModal(null)} aria-label="닫기">
              <X size={17} />
            </button>
          </div>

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
                    style={{ height: 28, padding: '0 10px' }}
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
          </div>

          <div className="modal-section-label">키보드 · 마우스 조작법</div>
          <p className="activity-desc" style={{ marginBottom: 0 }}>
            <strong>WASD / 방향키</strong> 이동 (Shift 달리기) · <strong>마우스 드래그</strong> 시점 회전 ·{' '}
            <strong>휠</strong> 줌 / 장비 회전
            <br />
            <strong>1~7</strong> 장비 선택 · <strong>클릭</strong> 펼치기 · <strong>R</strong> 회전 ·{' '}
            <strong>E</strong> 상호작용 · <strong>V</strong> 1인칭/3인칭 전환 · <strong>P</strong> 포토 모드 ·{' '}
            <strong>M</strong> 음소거
          </p>
        </div>
      )}
    </div>
  )
}
