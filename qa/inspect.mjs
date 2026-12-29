/** Lets every fade and slide come to rest, however slow the machine: a fixed wait mistook half-hidden buttons for stuck ones. */
export const rest = async (page) => {
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(120)
    await page.evaluate(() => Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => 0))),
      new Promise((done) => setTimeout(done, 8000)),
    ]).then(() => 0))
  }
}

/** Runs in the page: everything the camper can see that is out of reach, covered, too small to hit or too small to read. */
export const inspect = (touch) => {
  const wrong = []
  const dialog = [...document.querySelectorAll('.modal-backdrop, .account-sheet')].at(-1)
  // What lies under an open window is out of play; what scrolls inside one is in reach
  const inPlay = (el) => !dialog || dialog.contains(el)
  const scrolls = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p); if ((/auto|scroll/.test(o.overflowY) && p.scrollHeight > p.clientHeight + 2) || (/auto|scroll/.test(o.overflowX) && p.scrollWidth > p.clientWidth + 2)) return !p.classList.contains('title-overlay') } return false }
  const seen = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return el.offsetParent && s.pointerEvents !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.1 && r.width > 1 && r.height > 1 }
  const name = (el) => el.id || (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 14)
  for (const el of document.querySelectorAll('.camp-app button')) {
    if (!seen(el) || !inPlay(el) || scrolls(el)) continue
    const r = el.getBoundingClientRect()
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) wrong.push(`${name(el)} is off the screen`)
    else {
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      if (top && top !== el && !el.contains(top)) wrong.push(`${name(el)} is covered by ${top.className || top.tagName}`)
    }
    if (touch && (r.width < 39.5 || r.height < 39.5) && !el.classList.contains('first-camp-off')) wrong.push(`${name(el)} is ${Math.round(r.width)}x${Math.round(r.height)}`)
  }
  for (const el of document.querySelectorAll('.camp-app *')) {
    if (!seen(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    if (parseFloat(getComputedStyle(el).fontSize) < 11.9) wrong.push(`"${el.textContent.trim().slice(0, 12)}" is ${getComputedStyle(el).fontSize}`)
  }
  if (dialog) return [...new Set(wrong)]
  const panels = [...document.querySelectorAll('.first-camp, .camp-progress-pill, .interaction-prompt, .audio-unlock-badge, .gear-dock, .emote-toggle, .joystick-base, .mobile-top-row, .seated-bar')].filter(seen)
  for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
    const [p, q] = [panels[i].getBoundingClientRect(), panels[j].getBoundingClientRect()]
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) wrong.push(`${panels[i].className.split(' ')[0]} overlaps ${panels[j].className.split(' ')[0]}`)
  }
  return [...new Set(wrong)]
}

