import { useState } from 'react'
import { countAlmanac, nextFinds } from '../game/almanac'
import { useAlmanac } from './useAlmanac'

/** One book for everything gathered. Blanks stay in view, each with how to fill it. */
export function Almanac() {
  const sections = useAlmanac()
  const [page, setPage] = useState('fish')
  const next = nextFinds(sections)
  const { got, all } = countAlmanac(sections)
  const open = sections.find((s) => s.id === page) ?? sections[0]
  return (
    <div id="almanac">
      {next.length > 0 ? (
        <div className="almanac-next">
          <b>다음엔 이런 걸 해 볼까요?</b>
          {next.map((e) => (
            <span key={e.id}>
              {e.emoji} <strong>{e.name}</strong> {e.note}
            </span>
          ))}
        </div>
      ) : (
        got === all && <div className="almanac-next">🌟 도감의 모든 칸을 채웠어요. 이제 정말 이곳을 다 아는 캠퍼예요.</div>
      )}
      <div className="almanac-pages" role="tablist">
        {sections.map((s) => (
          <button key={s.id} id={`almanac-${s.id}`} type="button" role="tab" aria-selected={s === open} className={`mini-tab ${s === open ? 'active' : ''}`} onClick={() => setPage(s.id)}>
            {s.emoji} {s.title} {s.entries.filter((e) => e.got).length}/{s.entries.length}
          </button>
        ))}
      </div>
      <div className="collection-grid">
        {open.entries.map((e) => (
          <div key={e.id} className={`moment-badge ${e.got ? 'unlocked' : 'almanac-blank'}`}>
            <span className="almanac-mark">{e.emoji}</span>
            <div>
              <strong>{e.name}</strong>
              <small>{e.note}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
