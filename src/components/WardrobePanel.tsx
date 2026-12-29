import { Palette, RotateCcw, Shirt, Shuffle, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import {
  BACKPACK_OPTIONS,
  BOTTOM_OPTIONS,
  HAIR_OPTIONS,
  HEADWEAR_OPTIONS,
  OUTERWEAR_OPTIONS,
  OUTFIT_COLOR_PARTS,
  OUTFIT_PRESETS,
  type OutfitColorKey,
} from '../config/wardrobeCatalog'
import { useGameStore } from '../store/gameStore'

interface WardrobePanelProps {
  onClose: () => void
  onPlayChime: () => void
}

type WardrobeTab = 'presets' | 'styles' | 'colors'

export function WardrobePanel({ onClose, onPlayChime }: WardrobePanelProps) {
  const outfit = useGameStore((s) => s.outfit)
  const applyOutfitPreset = useGameStore((s) => s.applyOutfitPreset)
  const updateOutfit = useGameStore((s) => s.updateOutfit)
  const randomizeOutfit = useGameStore((s) => s.randomizeOutfit)
  const resetOutfit = useGameStore((s) => s.resetOutfit)

  const [tab, setTab] = useState<WardrobeTab>('presets')
  const [activeColorPart, setActiveColorPart] = useState<OutfitColorKey>('jacketColor')

  const currentColorSpec =
    OUTFIT_COLOR_PARTS.find((p) => p.key === activeColorPart) ?? OUTFIT_COLOR_PARTS[0]
  const currentHex = outfit[activeColorPart]

  return (
    <aside className="activity-card wardrobe-card glass-strong" id="panel-wardrobe" aria-label="캠퍼 복장 꾸미기">
      <div className="activity-header">
        <div className="activity-title">
          <Shirt size={17} />
          <span>캠퍼 복장 꾸미기</span>
        </div>
        <button type="button" className="close-btn" onClick={onClose} aria-label="복장 메뉴 닫기">
          <X size={16} />
        </button>
      </div>

      <p className="wardrobe-tip">
        ✨ 화면을 드래그해 캠퍼를 360° 돌려보며 의상과 색상을 자유롭게 조합해 보세요.
      </p>

      {/* 3 Clean Category Tabs */}
      <div className="mini-tab-row" role="tablist" aria-label="복장 탭">
        <button
          id="tab-wardrobe-presets"
          type="button"
          role="tab"
          aria-selected={tab === 'presets'}
          className={`mini-tab ${tab === 'presets' ? 'active' : ''}`}
          onClick={() => setTab('presets')}
        >
          <Sparkles size={13} style={{ display: 'inline', marginRight: 4 }} />
          프리셋 ({OUTFIT_PRESETS.length})
        </button>
        <button
          id="tab-wardrobe-styles"
          type="button"
          role="tab"
          aria-selected={tab === 'styles'}
          className={`mini-tab ${tab === 'styles' ? 'active' : ''}`}
          onClick={() => setTab('styles')}
        >
          <Shirt size={13} style={{ display: 'inline', marginRight: 4 }} />
          헤어·의상
        </button>
        <button
          id="tab-wardrobe-colors"
          type="button"
          role="tab"
          aria-selected={tab === 'colors'}
          className={`mini-tab ${tab === 'colors' ? 'active' : ''}`}
          onClick={() => setTab('colors')}
        >
          <Palette size={13} style={{ display: 'inline', marginRight: 4 }} />
          색상 커스텀
        </button>
      </div>

      {/* TAB 1: Curated Full-Look Presets */}
      {tab === 'presets' && (
        <div className="wardrobe-section">
          <div className="wardrobe-preset-grid">
            {OUTFIT_PRESETS.map((preset) => {
              const isSelected = outfit.presetId === preset.id
              return (
                <button
                  key={preset.id}
                  id={`btn-preset-${preset.id}`}
                  type="button"
                  className={`wardrobe-preset-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    applyOutfitPreset(preset.id)
                    onPlayChime()
                  }}
                >
                  <div className="wardrobe-preset-top">
                    <span className="wardrobe-preset-emoji">{preset.emoji}</span>
                    <span className="wardrobe-preset-name">{preset.name}</span>
                  </div>
                  <div className="wardrobe-preset-dots" aria-hidden="true">
                    <span style={{ background: preset.outfit.jacketColor }} />
                    <span style={{ background: preset.outfit.trimColor }} />
                    <span style={{ background: preset.outfit.pantsColor }} />
                    <span style={{ background: preset.outfit.hatColor }} />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 2: 3D Garment Silhouettes & Accessories */}
      {tab === 'styles' && (
        <div className="wardrobe-section wardrobe-scroll">
          <div className="sub-label">
            헤어스타일
          </div>
          <div className="wardrobe-chip-grid">
            {HAIR_OPTIONS.map((item) => (
              <button
                key={item.id}
                id={`btn-hair-${item.id}`}
                type="button"
                className={`wardrobe-chip ${outfit.hairStyle === item.id ? 'active' : ''}`}
                onClick={() => {
                  updateOutfit({ hairStyle: item.id })
                  onPlayChime()
                }}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="sub-label" style={{ marginTop: 10 }}>상의 · 아우터 실루엣</div>
          <div className="wardrobe-chip-grid">
            {OUTERWEAR_OPTIONS.map((item) => (
              <button
                key={item.id}
                id={`btn-outer-${item.id}`}
                type="button"
                className={`wardrobe-chip ${outfit.outerwear === item.id ? 'active' : ''}`}
                onClick={() => {
                  updateOutfit({ outerwear: item.id })
                  onPlayChime()
                }}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="sub-label" style={{ marginTop: 10 }}>
            하의 스타일
          </div>
          <div className="wardrobe-chip-grid two-col">
            {BOTTOM_OPTIONS.map((item) => (
              <button
                key={item.id}
                id={`btn-bottom-${item.id}`}
                type="button"
                className={`wardrobe-chip ${outfit.bottomStyle === item.id ? 'active' : ''}`}
                onClick={() => {
                  updateOutfit({ bottomStyle: item.id })
                  onPlayChime()
                }}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="sub-label" style={{ marginTop: 10 }}>
            모자 · 헤어 장식
          </div>
          <div className="wardrobe-chip-grid">
            {HEADWEAR_OPTIONS.map((item) => (
              <button
                key={item.id}
                id={`btn-hat-${item.id}`}
                type="button"
                className={`wardrobe-chip ${outfit.headwear === item.id ? 'active' : ''}`}
                onClick={() => {
                  updateOutfit({ headwear: item.id })
                  onPlayChime()
                }}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="sub-label" style={{ marginTop: 10 }}>
            배낭 · 액세서리
          </div>
          <div className="wardrobe-chip-grid three-col">
            {BACKPACK_OPTIONS.map((item) => (
              <button
                key={item.id}
                id={`btn-pack-${item.id}`}
                type="button"
                className={`wardrobe-chip ${outfit.backpackStyle === item.id ? 'active' : ''}`}
                onClick={() => {
                  updateOutfit({ backpackStyle: item.id })
                  onPlayChime()
                }}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="wardrobe-toggle-row">
            <button
              id="btn-toggle-scarf"
              type="button"
              className={`wardrobe-toggle-btn ${outfit.showScarf ? 'active' : ''}`}
              onClick={() => {
                updateOutfit({ showScarf: !outfit.showScarf })
                onPlayChime()
              }}
            >
              🧣 목도리 {outfit.showScarf ? '착용' : '해제'}
            </button>
            <button
              id="btn-toggle-glasses"
              type="button"
              className={`wardrobe-toggle-btn ${outfit.showGlasses ? 'active' : ''}`}
              onClick={() => {
                updateOutfit({ showGlasses: !outfit.showGlasses })
                onPlayChime()
              }}
            >
              👓 금테 안경 {outfit.showGlasses ? '착용' : '해제'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: Full Per-Part Color Customization (Curated Swatches + Native Unlimited Color Picker) */}
      {tab === 'colors' && (
        <div className="wardrobe-section">
          <div className="wardrobe-part-pills" role="group" aria-label="색상 변경 부위 선택">
            {OUTFIT_COLOR_PARTS.map((part) => (
              <button
                key={part.key}
                id={`btn-color-part-${part.key}`}
                type="button"
                className={`wardrobe-part-pill ${activeColorPart === part.key ? 'active' : ''}`}
                onClick={() => setActiveColorPart(part.key)}
              >
                <span className="wardrobe-part-dot" style={{ background: outfit[part.key] }} />
                <span>{part.label}</span>
              </button>
            ))}
          </div>

          <div className="wardrobe-color-box">
            <div className="wardrobe-color-header">
              <span>{currentColorSpec.label} 색상</span>
              <span className="wardrobe-hex-code">{currentHex.toUpperCase()}</span>
            </div>

            <div className="wardrobe-swatch-grid">
              {currentColorSpec.swatches.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`wardrobe-swatch ${currentHex.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                  style={{ background: hex }}
                  onClick={() => updateOutfit({ [activeColorPart]: hex })}
                  aria-label={`${currentColorSpec.label} 색상 ${hex}`}
                  title={hex}
                />
              ))}
            </div>

            <label className="wardrobe-custom-picker" htmlFor="wardrobe-native-color">
              <span>🎨 직접 색상 고르기 (자유 컬러)</span>
              <input
                id="wardrobe-native-color"
                type="color"
                value={currentHex}
                onChange={(e) => updateOutfit({ [activeColorPart]: e.target.value })}
              />
            </label>
          </div>
        </div>
      )}

      {/* Quick Footer Actions */}
      <div className="wardrobe-footer-row">
        <button
          id="btn-outfit-random"
          type="button"
          className="act-btn"
          onClick={() => {
            randomizeOutfit()
            onPlayChime()
          }}
        >
          <Shuffle size={14} />
          <span>랜덤 코디</span>
        </button>
        <button
          id="btn-outfit-reset"
          type="button"
          className="act-btn"
          onClick={() => {
            resetOutfit()
            onPlayChime()
          }}
        >
          <RotateCcw size={14} />
          <span>기본 복장</span>
        </button>
      </div>
    </aside>
  )
}
