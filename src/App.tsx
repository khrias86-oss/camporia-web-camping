import { watchNotice } from './cloud/notice'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { CampMoments, CampProgress } from './components/CampProgress'
import { GearDock } from './components/GearDock'
import { Modals } from './components/Modals'
import { ErrorBoundary, GraphicsNotice, NoGraphics } from './components/Notices'
import { PhotoOverlay } from './components/PhotoOverlay'
import { ActivityLayer } from './components/stage/ActivityLayer'
import { TitleOverlay } from './components/TitleOverlay'
import { TopBar } from './components/TopBar'
import { VirtualJoystick } from './components/VirtualJoystick'
import { ZenCompanionOverlay } from './components/ZenCompanionOverlay'
import { getDeviceClass, markBoot } from './diagnostics/device'
import { recordError, setDiagnosticFact } from './diagnostics/errorLog'
import { CampEngine } from './engine/CampEngine'
import { EngineContext } from './engine/EngineContext'
import { useGameStore } from './store/gameStore'
import { startProgression } from './store/progressStore'

/** Games where you still walk around and need the thumb stick. */
const WALKING_GAMES = new Set(['fireflies', 'clover', 'sakura_petals', 'snowflakes', 'meteors'])

const MeasureView = lazy(() => import('./components/MeasureView').then((m) => ({ default: m.MeasureView })))
const MEASURING = typeof location !== 'undefined' && new URLSearchParams(location.search).has('measure')

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<CampEngine | null>(null)
  const [zenMode, setZenMode] = useState(false)
  const [noGraphics, setNoGraphics] = useState(false)

  const hasEnteredWorld = useGameStore((s) => s.hasEnteredWorld)
  const isPhotoMode = useGameStore((s) => s.cameraMode === 'photo')
  const photoFilter = useGameStore((s) => s.photoFilter)
  const placing = useGameStore((s) => !!s.selectedGearToPlace)
  const hovering = useGameStore((s) => !!s.hoveredGear)
  const toast = useGameStore((s) => s.toast)
  const activity = useGameStore((s) => s.activeActivity)
  const lying = useGameStore((s) => s.emote === 'lie')
  const resting = useGameStore((s) => s.cameraMode === 'seated' || s.cameraMode === 'tent_rest')
  const walkingGame = useGameStore((s) => !!s.activeWorldGame && WALKING_GAMES.has(s.activeWorldGame))
  const blocked = useGameStore((s) => !!s.activeModal || !!s.activeScenario || !!s.selectedGearToPlace)
  // One thing at a time at the foot of the screen: something to do nearby comes before the hint about sound
  const silent = useGameStore((s) => !s.audioUnlocked && !s.audioMuted && !s.selectedGearToPlace && !s.nearbyInteraction && !s.nearbyAnimal)

  const enterWorld = useGameStore((s) => s.enterWorld)
  const setZenAutoOrbit = useGameStore((s) => s.setZenAutoOrbit)
  const showToast = useGameStore((s) => s.showToast)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const booted = markBoot()
    setDiagnosticFact('기기', getDeviceClass())
    let engine: CampEngine
    try {
      engine = new CampEngine(host)
    } catch (error) {
      recordError('engine/start', error)
      booted()
      host.replaceChildren()
      setNoGraphics(true)
      return
    }
    engineRef.current = engine
    return () => {
      booted()
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => startProgression(), [])
  useEffect(() => watchNotice(), [])

  const handleStart = (biomeId: string) => {
    engineRef.current?.audio.unlock()
    enterWorld(biomeId)
  }

  const handleZenComplete = useCallback(() => {
    engineRef.current?.audio.playZenBell()
    showToast('🔔 휴식 타이머가 끝났어요. 따뜻한 차 한 잔과 함께 기지개를 켜 보세요!')
  }, [showToast])

  const handleStick = useCallback((x: number, z: number) => engineRef.current?.setVirtualJoystick(x, z), [])

  const handleCloseZen = useCallback(() => {
    setZenMode(false)
    setZenAutoOrbit(false)
  }, [setZenAutoOrbit])

  const absorbed = (!!activity && activity !== 'wardrobe') || lying
  const canvasClass = [
    'camp-canvas-host',
    placing ? 'placing' : hovering ? 'hovering' : '',
    isPhotoMode ? `filter-${photoFilter}` : '',
  ].join(' ')

  return (
    <EngineContext value={engineRef}>
      <main className={`camp-app ${absorbed ? 'focus' : ''}`}>
        <div ref={hostRef} className={canvasClass} aria-label="3D 캠핑 월드 캔버스" />

        {noGraphics ? (
          <NoGraphics />
        ) : (
          <ErrorBoundary>
            {MEASURING && (
              <Suspense fallback={null}>
                <MeasureView />
              </Suspense>
            )}
            {!hasEnteredWorld && <TitleOverlay onStart={handleStart} />}

            {hasEnteredWorld && !isPhotoMode && !zenMode && (
              <>
                <TopBar onToggleZenMode={() => setZenMode(true)} onOpenVisitor={() => engineRef.current?.openVisitorInteraction()} />
                <CampProgress onCallShower={() => engineRef.current?.callMeteorShower()} />
                <CampMoments />
                {silent && !activity && (
                  <button
                    id="btn-audio-unlock"
                    type="button"
                    className="audio-unlock-badge glass-strong"
                    onClick={() => engineRef.current?.audio.unlock()}
                  >
                    🔈 한 번 탭하면 자연의 소리가 켜져요
                  </button>
                )}
                {!blocked && !lying && !resting && (!activity || (activity === 'biome_game' && walkingGame)) && <VirtualJoystick onMove={handleStick} />}
                <GearDock
                  onQuickSetup={() => engineRef.current?.applyRecommendedPreset()}
                  onConfirmPlacement={() => engineRef.current?.confirmSelectedGearPlacement()}
                />
                <ActivityLayer />
              </>
            )}

            {hasEnteredWorld && zenMode && <ZenCompanionOverlay active={zenMode} onClose={handleCloseZen} onTimerComplete={handleZenComplete} />}
            {hasEnteredWorld && isPhotoMode && <PhotoOverlay />}
            {hasEnteredWorld && <Modals />}
            <GraphicsNotice />

            {toast && (
              <div key={toast.id} className="toast-pill glass-strong" role="status">
                {toast.message}
              </div>
            )}
          </ErrorBoundary>
        )}
      </main>
    </EngineContext>
  )
}

export default App
