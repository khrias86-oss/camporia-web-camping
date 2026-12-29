import { useEffect, useState } from 'react'
import { dayNumber, postcardFor, todayLog } from '../game/today'
import { useProgressStore } from '../store/progressStore'

/** Today by the camper's own calendar, noticed again whenever the page comes back into view. */
export function useToday() {
  const [day, setDay] = useState(() => dayNumber())
  useEffect(() => {
    const look = () => setDay(dayNumber())
    const timer = window.setInterval(look, 60_000)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  const log = todayLog(useProgressStore((s) => s.today), day)
  const card = postcardFor(day)
  return { card, got: Math.min(card.goal, log.got ?? 0), seen: !!log.seen }
}
