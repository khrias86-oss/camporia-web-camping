import { josa } from '../utils/korean'
import { ChevronDown, Flame, RefreshCw, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { GEAR_CATALOG } from '../config/gearCatalog'
import { computeCozyReport } from '../game/cozyScore'
import { FISH } from '../game/fish'
import { CAMPER_LEVELS, levelForWarmth, levelProgress } from '../game/levels'
import { WISH_BY_ID } from '../game/wishes'
import { CAMP_STORIES, honourOf } from '../game/campStories'
import { guideStep } from '../game/firstCamp'
import { FirstCampGuide } from './FirstCampGuide'
import { NoticeStrip } from './NoticeStrip'
import { PostcardNote, PostcardStrip } from './PostcardStrip'
import { useNotice } from '../cloud/notice'
import { useGameStore } from '../store/gameStore'
import { useProgressStore } from '../store/progressStore'

const EMPTY: never[] = []

function Stars({ n }: { n: number }) {
  return (
    <span className="cozy-stars" aria-label={`아늑함 ${n}성`}>
      {'★'.repeat(n)}
      <i>{'★'.repeat(5 - n)}</i>
    </span>
  )
}

/** Always-visible camper pill that opens into today's wishes and a reading of the camp layout. */
export function CampProgress({ onCallShower }: { onCallShower: () => void }) {
  const notice = useNotice((s) => s.notice)
  const [open, setOpen] = useState(false)
  const warmth = useProgressStore((s) => s.warmth)
  const wishes = useProgressStore((s) => s.wishes)
  const fishLog = useProgressStore((s) => s.fishLog)
  const redraw = useProgressStore((s) => s.redrawWishes)
  const skyEvent = useProgressStore((s) => s.skyEvent)
  const guiding = useProgressStore((s) => !!guideStep(s.guide))
  const stories = useProgressStore((s) => s.stories)
  const readStory = useProgressStore((s) => s.readStory)
  const items = useGameStore((s) => s.biomeGearMap[s.biomeId]) ?? EMPTY
  const activeActivity = useGameStore((s) => s.activeActivity)
  const canCall = useGameStore((s) => s.weather === 'clear' && (s.hour >= 20 || s.hour < 4.5))
  const report = useMemo(() => computeCozyReport(items), [items])

  const level = levelForWarmth(warmth)
  const next = CAMPER_LEVELS.find((l) => l.level === level.level + 1)
  const nextGear = GEAR_CATALOG.find((g) => g.unlockLevel === level.level + 1)
  const done = wishes.filter((w) => w.got >= (WISH_BY_ID.get(w.id)?.goal ?? 1)).length
  const allDone = done === wishes.length
  const nextWish = wishes.map((w) => ({ w, spec: WISH_BY_ID.get(w.id) })).find(({ w, spec }) => spec && w.got < spec.goal)?.spec

  if (activeActivity) return null

  return (
    <section className={`camp-progress ${open ? 'open' : ''}`}>
      <button
        id="btn-camp-progress"
        type="button"
        className="camp-progress-pill glass-panel"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="warmth-ring" style={{ ['--p' as string]: `${levelProgress(warmth) * 360}deg` }}>
          <b>{level.level}</b>
        </span>
        <span className="camp-progress-text">
          <strong>{honourOf(stories) ?? level.title}</strong>
          <small>
            {nextWish ? `${nextWish.emoji} ${nextWish.title}` : '📜 새 위시가 도착했어요'}
            <em>
              {done}/{wishes.length}
            </em>
          </small>
        </span>
        <ChevronDown size={15} className="chev" />
      </button>

      {!open && (notice ? <NoticeStrip /> : guiding ? <FirstCampGuide /> : <PostcardStrip />)}

      {open && (
        <div className="camp-progress-card glass-strong" id="camp-progress-card">
          <button type="button" className="close-btn camp-progress-close" onClick={() => setOpen(false)} aria-label="닫기">
            <X size={14} />
          </button>
          <div className="cp-head">
            <Flame size={15} /> 온기 {warmth}
            {next && <em>다음 레벨까지 {next.at - warmth}</em>}
          </div>
          <div className="cp-bar">
            <i style={{ width: `${levelProgress(warmth) * 100}%` }} />
          </div>
          {nextGear && next && (
            <p className="cp-note">
              Lv.{next.level}에 <strong>{nextGear.name}</strong>{josa(nextGear.name, '이', '가').slice(nextGear.name.length)} 가방에 들어와요
            </p>
          )}

          {!next && (
            <div id="camp-stories">
              <h4>캠핑장 이야기</h4>
              {CAMP_STORIES.map((story) => {
                const at = stories[story.id] ?? 0
                return (
                  <div key={story.id} className="camp-story">
                    <strong>
                      {story.emoji} {story.title}
                    </strong>
                    <span className="camp-story-pages">
                      {story.chapters.map((_, i) => (
                        <button key={i} type="button" disabled={i >= at} onClick={() => readStory({ story, at: i })}>
                          {i + 1}장
                        </button>
                      ))}
                    </span>
                    <small>{at < story.chapters.length ? `다음 장: ${story.chapters[at].hint}` : `끝까지 읽었어요 · ${story.honour}`}</small>
                  </div>
                )
              })}
            </div>
          )}

          <PostcardNote />

          <h4>위시</h4>
          <ul className="wish-list">
            {wishes.map((w) => {
              const spec = WISH_BY_ID.get(w.id)
              if (!spec) return null
              const ok = w.got >= spec.goal
              return (
                <li key={w.id} className={ok ? 'done' : ''}>
                  <span className="wish-emoji">{ok ? '✅' : spec.emoji}</span>
                  <span>
                    <strong>{spec.title}</strong>
                    <small>{spec.hint}</small>
                  </span>
                  <em>{ok ? `+${spec.warmth}` : `${w.got}/${spec.goal}`}</em>
                </li>
              )
            })}
          </ul>
          {allDone && (
            <button id="btn-new-wishes" type="button" className="act-btn primary" onClick={redraw}>
              <RefreshCw size={14} />
              <span>새 위시 받기</span>
            </button>
          )}

          <h4>
            아늑함 <Stars n={report.stars} />
          </h4>
          <div className="cozy-grid">
            {report.criteria.map((c) => (
              <div key={c.id}>
                <span>{c.label}</span>
                <div className="cp-bar thin">
                  <i style={{ width: `${(c.got / c.max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          {report.nextTip && <p className="cp-note">💡 {report.nextTip}</p>}

          {Object.keys(fishLog).length > 0 && (
            <>
              <h4>
                물고기 수첩 {Object.keys(fishLog).length}/{FISH.length}
              </h4>
              <div className="fish-row">
                {FISH.map((f) => (
                  <span key={f.id} className={fishLog[f.id] ? '' : 'unknown'}>
                    {fishLog[f.id] ? `${f.emoji} ${f.name} ${fishLog[f.id]}cm` : '？'}
                  </span>
                ))}
              </div>
            </>
          )}

          {level.level >= 5 && canCall && !skyEvent && (
            <button id="btn-call-shower" type="button" className="act-btn" onClick={onCallShower}>
              <Sparkles size={14} />
              <span>유성우 부르기</span>
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/** Centre-screen moments: level-ups and once-in-a-while skies. */
export function CampMoments() {
  const levelUp = useProgressStore((s) => s.levelUp)
  const dismiss = useProgressStore((s) => s.dismissLevelUp)
  const skyEvent = useProgressStore((s) => s.skyEvent)
  const wished = useProgressStore((s) => s.wishedThisShower)
  const wish = useProgressStore((s) => s.makeMeteorWish)
  const scenario = useGameStore((s) => s.activeScenario)
  const page = useProgressStore((s) => s.storyPage)
  const readStory = useProgressStore((s) => s.readStory)
  const occupied = useGameStore((s) => !!s.activeActivity || !!s.activeWorldGame || s.cameraMode === 'photo' || !!s.emote)

  return (
    <>
      {skyEvent === 'meteor_shower' && !wished && !scenario && (
        <button id="btn-meteor-wish" type="button" className="sky-event-btn glass-strong" onClick={wish}>
          🌠 유성우가 쏟아져요 · <strong>소원 빌기</strong>
        </button>
      )}
      {page && !levelUp && !scenario && !occupied && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={page.story.title} style={{ zIndex: 44 }}>
          <div className="scenario-card glass-strong level-card" id="story-page">
            <div className="level-medal">{page.story.emoji}</div>
            <h3 className="scenario-title">{page.story.title}</h3>
            <p className="story-text">{page.story.chapters[page.at].page}</p>
            {page.at === page.story.chapters.length - 1 && (
              <p className="level-unlock">
                이제 <strong>{page.story.honour}</strong>{josa(page.story.honour, '이라', '라').slice(page.story.honour.length)} 불려요
              </p>
            )}
            <button id="btn-story-ok" type="button" className="act-btn primary" onClick={() => readStory(null)}>
              <span>{page.at === page.story.chapters.length - 1 ? '이야기 덮기' : `${page.at + 1}장 덮기`}</span>
            </button>
          </div>
        </div>
      )}
      {levelUp && !scenario && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="레벨 상승" style={{ zIndex: 44 }}>
          <div className="scenario-card glass-strong level-card">
            <div className="level-medal">{levelUp.level}</div>
            <h3 className="scenario-title">{levelUp.title}</h3>
            <p className="scenario-prompt">캠퍼 레벨 {levelUp.level} 달성! 캠프가 한 뼘 더 아늑해졌어요.</p>
            {levelUp.unlocks.map((u) => (
              <p key={u.name} className="level-unlock">
                🎒 새 장비 <strong>{u.name}</strong>
              </p>
            ))}
            {levelUp.perk && <p className="level-unlock">✨ {levelUp.perk}</p>}
            <button id="btn-levelup-ok" type="button" className="act-btn primary" onClick={dismiss}>
              <span>좋아요</span>
            </button>
          </div>
        </div>
      )}
    </>
  )
}
