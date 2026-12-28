import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityPanel } from './components/ActivityPanel'
import { CampMoments, CampProgress } from './components/CampProgress'
import { GearDock } from './components/GearDock'
import { Modals } from './components/Modals'
import { PhotoOverlay } from './components/PhotoOverlay'
import { TitleOverlay } from './components/TitleOverlay'
import { TopBar } from './components/TopBar'
import { VirtualJoystick } from './components/VirtualJoystick'
import { ZenCompanionOverlay } from './components/ZenCompanionOverlay'
import { CampEngine } from './engine/CampEngine'
import { useGameStore } from './store/gameStore'
import { startProgression } from './store/progressStore'

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<CampEngine | null>(null)
  const [zenMode, setZenMode] = useState(false)

  const hasEnteredWorld = useGameStore((s) => s.hasEnteredWorld)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const selectedGearToPlace = useGameStore((s) => s.selectedGearToPlace)
  const hoveredGear = useGameStore((s) => s.hoveredGear)
  const photoFilter = useGameStore((s) => s.photoFilter)
  const toast = useGameStore((s) => s.toast)

  const enterWorld = useGameStore((s) => s.enterWorld)
  const audioUnlocked = useGameStore((s) => s.audioUnlocked)
  const audioMuted = useGameStore((s) => s.audioMuted)
  const setZenAutoOrbit = useGameStore((s) => s.setZenAutoOrbit)
  const showToast = useGameStore((s) => s.showToast)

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

  useEffect(() => startProgression(), [])

  const handleStart = (biomeId: string) => {
    engineRef.current?.audio.unlock()
    enterWorld(biomeId)
  }

  const handleZenComplete = useCallback(() => {
    engineRef.current?.audio.playZenBell()
    showToast('🔔 휴식 타이머가 완료되었습니다. 따뜻한 차 한 잔과 함께 스트레칭해 보세요!')
  }, [showToast])

  const handleCloseZen = useCallback(() => {
    setZenMode(false)
    setZenAutoOrbit(false)
  }, [setZenAutoOrbit])

  const activeActivity = useGameStore((s) => s.activeActivity)
  const activeModal = useGameStore((s) => s.activeModal)
  const activeScenario = useGameStore((s) => s.activeScenario)
  const isPhotoMode = cameraMode === 'photo'
  const filterClass = isPhotoMode ? `filter-${photoFilter}` : ''
  const cursorClass = selectedGearToPlace ? 'placing' : hoveredGear ? 'hovering' : ''

  return (
    <main className="camp-app">
      <div
        ref={hostRef}
        className={`camp-canvas-host ${cursorClass} ${filterClass}`}
        aria-label="3D 캠핑 월드 캔버스"
      />

      {!hasEnteredWorld && <TitleOverlay onStart={handleStart} />}

      {hasEnteredWorld && !isPhotoMode && !zenMode && (
        <>
          <TopBar
            onToggleZenMode={() => setZenMode(true)}
            onOpenVisitor={() => engineRef.current?.openVisitorInteraction()}
          />
          <CampProgress onCallShower={() => engineRef.current?.callMeteorShower()} />
          <CampMoments />
          {!audioUnlocked && !audioMuted && !activeActivity && (
            <button
              id="btn-audio-unlock"
              type="button"
              className="audio-unlock-badge glass-strong"
              onClick={() => engineRef.current?.audio.unlock()}
            >
              🔈 한 번 탭하면 자연의 소리가 켜져요
            </button>
          )}
          <ActivityPanel
            onInteract={() => engineRef.current?.triggerNearbyInteraction()}
            onCelebrateVisitor={() => engineRef.current?.celebrateVisitor()}
            onFeedAnimal={(snackId) => engineRef.current?.feedAnimal(snackId)}
            onPetAnimal={() => engineRef.current?.petAnimal()}
            onSetAnimalBehavior={(mode) => engineRef.current?.setAnimalBehaviorMode(mode)}
            onPlayNote={(freq) => engineRef.current?.audio.playNote(freq)}
            onBondLevelUpSound={() => engineRef.current?.audio.playBondLevelUp()}
            onFireWhoosh={() => engineRef.current?.audio.playFireWhoosh()}
            onAimSky={(yaw, pitch) => engineRef.current?.aimSkyAt(yaw, pitch)}
            onTriggerWorldGame={(action, val) => engineRef.current?.triggerWorldGameAction(action, val)}
            onChooseScenario={(choiceId) => engineRef.current?.chooseScenarioOption(choiceId)}
            onPackGear={(itemId) => engineRef.current?.packGearByType(itemId)}
          />
          <VirtualJoystick
            onMove={(x, z) => engineRef.current?.setVirtualJoystick(x, z)}
            hidden={
              !!activeModal ||
              !!activeScenario ||
              !!selectedGearToPlace ||
              (!!activeActivity && activeActivity !== 'biome_game')
            }
          />
          <GearDock
            onQuickSetup={() => engineRef.current?.applyRecommendedPreset()}
            onConfirmPlacement={() => engineRef.current?.confirmSelectedGearPlacement()}
          />
        </>
      )}

      {hasEnteredWorld && zenMode && (
        <ZenCompanionOverlay
          active={zenMode}
          onClose={handleCloseZen}
          onTimerComplete={handleZenComplete}
        />
      )}

      {hasEnteredWorld && isPhotoMode && <PhotoOverlay />}

      {hasEnteredWorld && <Modals />}

      {toast && (
        <div key={toast.id} className={`toast-pill glass-strong ${activeActivity === 'biome_game' ? 'low' : ''}`} role="status">
          {toast.message}
        </div>
      )}
    </main>
  )
}

export default App
