import { X } from 'lucide-react'
import { useNotice } from '../cloud/notice'

export function NoticeStrip() {
  const notice = useNotice((s) => s.notice)
  const putAway = useNotice((s) => s.putAway)
  if (!notice) return null
  return (
    <div className="first-camp postcard notice-strip glass-strong" id="notice" role="status">
      <p>
        <small>📢 캠핑장 소식</small>
        {notice.text}
      </p>
      <button id="btn-notice-away" type="button" className="first-camp-off" onClick={putAway} aria-label="소식 닫기" title="닫기">
        <X size={15} />
      </button>
    </div>
  )
}
