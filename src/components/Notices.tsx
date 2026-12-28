import { Component, type ErrorInfo, type ReactNode } from 'react'
import { buildReport, recordError } from '../diagnostics/errorLog'
import { useGameStore } from '../store/gameStore'

async function copyReport(button: HTMLButtonElement): Promise<void> {
  const text = buildReport()
  try {
    await navigator.clipboard.writeText(text)
    button.textContent = '복사했어요'
  } catch {
    // Clipboard blocked: show the text so it can be selected by hand
    window.prompt('아래 내용을 복사해 주세요', text)
  }
}

export function CopyReportButton({ className = 'tray-pill' }: { className?: string }) {
  return (
    <button id="btn-copy-report" type="button" className={className} onClick={(e) => void copyReport(e.currentTarget)}>
      진단 기록 복사
    </button>
  )
}

/** Shown when this browser can't give us a 3D canvas at all. */
export function NoGraphics() {
  return (
    <div className="notice" role="alert">
      <h2>🏕️ 이 화면에서는 3D 그래픽을 켤 수 없어요</h2>
      <p>
        브라우저가 WebGL을 허용하지 않고 있어요. 다른 탭을 닫고 새로고침하거나, 최신 Safari·Chrome에서 다시 열어 주세요. PC라면 브라우저 설정의
        ‘하드웨어 가속’이 켜져 있는지 확인해 주세요. 저장된 캠프는 그대로 있어요.
      </p>
      <div className="notice-actions">
        <button type="button" className="stage-primary" onClick={() => window.location.reload()}>
          다시 열기
        </button>
        <CopyReportButton />
      </div>
    </div>
  )
}

/** The browser took the graphics away for a moment (usually memory). It is normally back within a second. */
export function GraphicsNotice() {
  const notice = useGameStore((s) => s.graphicsNotice)
  if (!notice) return null
  return (
    <div className="notice soft" role="alert">
      <h2>화면을 다시 그리는 중이에요</h2>
      {notice === 'stuck' && (
        <>
          <p>조금 오래 걸리고 있어요. 다시 열면 캠프가 그대로 돌아와요.</p>
          <button type="button" className="stage-primary" onClick={() => window.location.reload()}>
            다시 열기
          </button>
        </>
      )}
    </div>
  )
}

/** A fault in one part of the interface must never leave a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    recordError(`ui${(info.componentStack ?? '').trim().split('\n')[0].replace(/^\s*at\s+/, '/').slice(0, 40)}`, error)
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback
    return (
      <div className="notice" role="alert">
        <h2>🏕️ 텐트 줄이 엉켰어요</h2>
        <p>화면을 그리다 문제가 생겼어요. 다시 열면 저장된 캠프가 그대로 돌아와요.</p>
        <div className="notice-actions">
          <button type="button" className="stage-primary" onClick={() => window.location.reload()}>
            다시 열기
          </button>
          <CopyReportButton />
        </div>
      </div>
    )
  }
}
