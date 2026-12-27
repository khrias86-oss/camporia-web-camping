import { useEffect, useRef } from 'react'
import { ActivityPanel } from './components/ActivityPanel'
import { GearDock } from './components/GearDock'
import { Modals } from './components/Modals'
import { PhotoOverlay } from './components/PhotoOverlay'
import { TitleOverlay } from './components/TitleOverlay'
import { TopBar } from './components/TopBar'
import { CampEngine } from './engine/CampEngine'
import { useGameStore } from './store/gameStore'

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<CampEngine | null>(null)

  const hasEnteredWorld = useGameStore((s) => s.hasEnteredWorld)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const selectedGearToPlace = useGameStore((s) => s.selectedGearToPlace)
  const photoFilter = useGameStore((s) => s.photoFilter)
  const toast = useGameStore((s) => s.toast)

  const enterWorld = useGameStore((s) => s.enterWorld)
  const setAudioUnlocked = useGameStore((s) => s.setAudioUnlocked)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const engine = new CampEngine(host)
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  const handleStart = (biomeId: string) => {
    if (engineRef.current?.audio.unlock()) {
      setAudioUnlocked(true)
    }
    enterWorld(biomeId)
  }

  const isPhotoMode = cameraMode === 'photo'
  const filterClass = isPhotoMode ? `filter-${photoFilter}` : ''

  return (
    <main className="camp-app">
      <div
        ref={hostRef}
        className={`camp-canvas-host ${selectedGearToPlace ? 'placing' : ''} ${filterClass}`}
        aria-label="3D 캠핑 월드 캔버스"
      />

      {!hasEnteredWorld && <TitleOverlay onStart={handleStart} />}

      {hasEnteredWorld && !isPhotoMode && (
        <>
          <TopBar />
          <ActivityPanel onInteract={() => engineRef.current?.triggerNearbyInteraction()} />
          <GearDock onQuickSetup={() => engineRef.current?.applyRecommendedPreset()} />
          <div className="controls-hint">
            WASD 이동 · 드래그 회전 · V 1인칭/3인칭 · 1~7 장비 · E 상호작용 · P 포토
          </div>
        </>
      )}

      {hasEnteredWorld && isPhotoMode && <PhotoOverlay />}

      {hasEnteredWorld && <Modals />}

      {toast && (
        <div key={toast.id} className="toast-pill glass-strong" role="status">
          {toast.message}
        </div>
      )}
    </main>
  )
}

export default App
