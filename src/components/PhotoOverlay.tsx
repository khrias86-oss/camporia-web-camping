import { Camera, X } from 'lucide-react'
import { useGameStore, type PhotoFilter } from '../store/gameStore'

const FILTERS: Array<{ id: PhotoFilter; label: string }> = [
  { id: 'natural', label: '내추럴' },
  { id: 'warm_film', label: '웜 필름' },
  { id: 'sunset_vintage', label: '노을 빈티지' },
  { id: 'moonlight', label: '달빛 모노' },
]

export function PhotoOverlay() {
  const photoFilter = useGameStore((s) => s.photoFilter)
  const previousStandingMode = useGameStore((s) => s.previousStandingMode)
  const setPhotoFilter = useGameStore((s) => s.setPhotoFilter)
  const requestPhotoCapture = useGameStore((s) => s.requestPhotoCapture)
  const setCameraMode = useGameStore((s) => s.setCameraMode)

  return (
    <div className="photo-overlay glass-strong" aria-label="포토 모드 컨트롤">
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          className={`photo-filter-btn ${photoFilter === f.id ? 'active' : ''}`}
          onClick={() => setPhotoFilter(f.id)}
        >
          {f.label}
        </button>
      ))}
      <span className="divider-v" />
      <button
        id="btn-capture-photo"
        type="button"
        className="shutter-btn"
        onClick={() => requestPhotoCapture(true)}
      >
        <Camera size={15} />
        <span>스냅샷 저장</span>
      </button>
      <button
        id="btn-exit-photo"
        type="button"
        className="close-btn"
        onClick={() => setCameraMode(previousStandingMode)}
        aria-label="포토 모드 나가기"
      >
        <X size={16} />
      </button>
    </div>
  )
}
