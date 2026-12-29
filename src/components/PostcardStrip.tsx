import { Check, X } from 'lucide-react'
import { PLACE, SKY } from '../game/almanac'
import type { Postcard } from '../game/today'
import { VISITOR_BY_BIOME } from '../engine/BiomeVisitorSystem'
import { useGameStore } from '../store/gameStore'
import { useProgressStore } from '../store/progressStore'
import { useToday } from './useToday'

function useGo(card: Postcard) {
  const putAway = useProgressStore((s) => s.putAwayPostcard)
  return () => {
    const g = useGameStore.getState()
    if (g.biomeId !== card.biomeId) g.setBiome(card.biomeId)
    g.setWeather(card.weather)
    g.setHour(card.hour)
    putAway()
  }
}

/** The card on the day it arrives: one line under the camper's name, until it is answered or put away. */
export function PostcardStrip() {
  const { card, got, seen } = useToday()
  const go = useGo(card)
  const off = useProgressStore((s) => s.postcardsOff)
  const putAway = useProgressStore((s) => s.putAwayPostcard)
  const busy = useGameStore((s) => !!s.selectedGearToPlace || !!s.activeScenario || s.cameraMode === 'seated' || s.cameraMode === 'tent_rest')
  if (off || seen || busy || got >= card.goal) return null
  const from = VISITOR_BY_BIOME[card.biomeId]
  return (
    <div className="first-camp postcard glass-strong" id="postcard" role="status">
      <p>
        <small>
          💌 {from.name}의 엽서 · {SKY[card.weather]} {PLACE[card.biomeId]}
        </small>
        {card.line}
      </p>
      <button id="btn-postcard-go" type="button" className="first-camp-do" onClick={go}>
        가 보기
      </button>
      <button id="btn-postcard-away" type="button" className="first-camp-off" onClick={putAway} aria-label="엽서 넣어 두기" title="넣어 두기">
        <X size={15} />
      </button>
    </div>
  )
}

/** The same card in the camper's notes, all day long. */
export function PostcardNote() {
  const { card, got } = useToday()
  const go = useGo(card)
  const off = useProgressStore((s) => s.postcardsOff)
  const here = useGameStore((s) => s.biomeId === card.biomeId && s.weather === card.weather)
  if (off) return null
  const from = VISITOR_BY_BIOME[card.biomeId]
  const done = got >= card.goal
  return (
    <div className="postcard-note" id="postcard-note">
      <h4>오늘의 엽서</h4>
      <p>
        {from.emoji} “{card.line}”
      </p>
      <div>
        <span>
          <small>
            {SKY[card.weather]} {PLACE[card.biomeId]}에서
          </small>
          {card.emoji} {card.wish}
        </span>
        {done ? (
          <em>
            <Check size={14} /> 도감에 넣었어요
          </em>
        ) : here ? (
          <em>
            {got}/{card.goal}
          </em>
        ) : (
          <button type="button" className="first-camp-do" onClick={go}>
            가 보기
          </button>
        )}
      </div>
    </div>
  )
}
