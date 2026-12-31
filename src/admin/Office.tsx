import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { levelForWarmth } from '../game/levels'
import { API, ask, DeskError, FILTERS, LOG_WORDS, lastSeen, pick, size, tally, when, type Camper, type Filter, type LogLine, type Order } from './desk'

const KEY = 'camporia_desk_pass'
/** The pass lives only as long as this tab. */
const kept = {
  get: () => {
    try {
      return sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  },
  set: (v: string | null) => {
    try {
      if (v) sessionStorage.setItem(KEY, v)
      else sessionStorage.removeItem(KEY)
    } catch {
      // Storage blocked: the pass goes on from memory
    }
  },
}

function Gate({ said, onOpen }: { said: string | null; onOpen: (pass: string) => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(said)
  const enter = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onOpen(String((await ask('admin_login', { password })).pass))
    } catch (x) {
      setError(x instanceof DeskError ? x.message : '들어가지 못했어요.')
      setBusy(false)
    }
  }
  return (
    <main className="gate">
      <form className="card" onSubmit={(e) => void enter(e)}>
        <h1>캠포리아 관리소</h1>
        <p>캠포리아를 운영하는 사람만 들어올 수 있어요.</p>
        <input type="text" name="username" autoComplete="username" value="camporia-admin" readOnly hidden />
        <label>
          관리자 비밀번호
          <input id="desk-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button id="desk-enter" className="main" disabled={busy || !password}>{busy ? '여는 중…' : '들어가기'}</button>
        <a href="./">게임으로 가기</a>
      </form>
    </main>
  )
}

type Doing = 'suspend' | 'sign_out' | 'reset' | 'remove'

function CamperRow({ c, now, send }: { c: Camper; now: number; send: (action: string, c: Camper, extra?: Record<string, unknown>) => Promise<Record<string, unknown> | null> }) {
  const [open, setOpen] = useState(false)
  const [doing, setDoing] = useState<Doing | null>(null)
  const [busy, setBusy] = useState(false)
  const [typed, setTyped] = useState('')
  const [handed, setHanded] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const level = levelForWarmth(c.warmth)
  const run = async (action: string, extra?: Record<string, unknown>) => {
    setBusy(true)
    const r = await send(action, c, extra)
    setBusy(false)
    if (!r) return
    setDoing(null)
    if (typeof r.password === 'string') setHanded(r.password)
  }
  const sure: Record<Doing, { text: string; label: string; go: () => void }> = {
    suspend: { text: '이 계정은 로그인과 저장이 막혀요. 저장된 캠프는 그대로 있고, 언제든 풀 수 있어요.', label: '이용 정지', go: () => void run('admin_suspend', { on: true }) },
    sign_out: { text: '모든 기기에서 로그아웃돼요. 아직 서버로 보내지 않은 변경은 그 기기에만 남아요.', label: '모두 로그아웃', go: () => void run('admin_sign_out') },
    reset: { text: '지금 비밀번호는 바로 못 쓰게 되고 모든 기기에서 로그아웃돼요. 본인이 맞는지 먼저 확인해 주세요.', label: '임시 비밀번호 만들기', go: () => void run('admin_reset') },
    remove: { text: `계정과 캠프, 일지가 모두 지워지고 되돌릴 수 없어요. 지우려면 별명 "${c.name}"을(를) 그대로 적어 주세요.`, label: '영구 삭제', go: () => void run('admin_remove', { name: typed }) },
  }
  return (
    <li className={`camper${c.suspendedAt ? ' stopped' : ''}`}>
      <button type="button" className="head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="who">
          <strong>{c.name}</strong>
          {c.suspendedAt && <em className="tag bad">정지</em>}
          {c.temp && <em className="tag">임시 비밀번호</em>}
        </span>
        <span className="seen">{when(lastSeen(c), now)}</span>
        <span className="sub">레벨 {level.level} · 캠핑장 {c.camps}곳 · 일지 {c.notes}장</span>
      </button>
      {open && (
        <div className="body">
          <dl>
            <div><dt>가입</dt><dd>{c.createdAt ? new Date(c.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '기록 없음'}</dd></div>
            <div><dt>최근 로그인</dt><dd>{when(c.loginAt, now)}</dd></div>
            <div><dt>최근 저장</dt><dd>{when(c.savedAt, now)}</dd></div>
            <div><dt>온기</dt><dd>{c.warmth.toLocaleString('ko-KR')}</dd></div>
            <div><dt>펼친 장비</dt><dd>{c.gear}개</dd></div>
            <div><dt>일지 사진</dt><dd>{c.photos}장</dd></div>
            <div><dt>저장 크기</dt><dd>{size(c.bytes)}</dd></div>
          </dl>
          {handed && (
            <div className="handed">
              <p>임시 비밀번호예요. 지금만 보이니 본인에게 전해 주세요.</p>
              <code>{handed}</code>
              <button type="button" onClick={() => void navigator.clipboard.writeText(handed).then(() => setCopied(true), () => setCopied(false))}>{copied ? '복사했어요' : '복사'}</button>
            </div>
          )}
          {doing ? (
            <form className="sure" onSubmit={(e) => { e.preventDefault(); sure[doing].go() }}>
              <p>{sure[doing].text}</p>
              {doing === 'remove' && <input aria-label="별명 확인" autoCapitalize="none" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}
              <div className="row">
                <button type="button" onClick={() => { setDoing(null); setTyped('') }}>그만두기</button>
                <button className="danger" disabled={busy || (doing === 'remove' && typed.normalize('NFC').trim() !== c.name)}>{busy ? '잠시만요…' : sure[doing].label}</button>
              </div>
            </form>
          ) : (
            <div className="row">
              {c.suspendedAt ? <button type="button" disabled={busy} onClick={() => void run('admin_suspend', { on: false })}>정지 풀기</button> : <button type="button" onClick={() => setDoing('suspend')}>이용 정지</button>}
              <button type="button" onClick={() => setDoing('sign_out')}>모두 로그아웃</button>
              <button type="button" onClick={() => setDoing('reset')}>비밀번호 재발급</button>
              <button type="button" className="quiet" onClick={() => setDoing('remove')}>계정 삭제</button>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

function Desk({ pass, onClose }: { pass: string; onClose: (said: string | null) => void }) {
  const [campers, setCampers] = useState<Camper[] | null>(null)
  const [log, setLog] = useState<LogLine[]>([])
  const [waiting, setWaiting] = useState(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [find, setFind] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [order, setOrder] = useState<Order>('seen')
  const [shown, setShown] = useState(50)

  const failed = useCallback((x: unknown) => {
    if (x instanceof DeskError && x.code === 'signed_out') onClose(x.message)
    else setError(x instanceof DeskError ? x.message : '문제가 생겼어요. 새로 고침해 주세요.')
  }, [onClose])

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      let last = Infinity
      for (;;) {
        const r = await ask('admin_list', { pass })
        const left = Number(r.waiting) || 0
        setCampers(r.campers as Camper[])
        setLog(r.log as LogLine[])
        setNow(Date.now())
        setWaiting(left)
        // Stop as well if a round brought nothing new, rather than asking for ever
        if (!left || left >= last) break
        last = left
      }
    } catch (x) {
      failed(x)
    } finally {
      setBusy(false)
    }
  }, [pass, failed])
  useEffect(() => void load(), [load])

  const send = async (action: string, c: Camper, extra: Record<string, unknown> = {}) => {
    setError(null)
    try {
      const r = await ask(action, { pass, id: c.id, ...extra })
      const next = r.camper as Partial<Camper> | undefined
      setCampers((all) => (all ?? []).flatMap((x) => (x.id !== c.id ? [x] : next ? [{ ...x, ...next }] : [])))
      const what = action === 'admin_suspend' ? (extra.on ? 'suspend' : 'restore') : action.replace('admin_', '')
      setLog((l) => [{ at: Date.now(), what, ...(next ? { who: c.name } : {}) }, ...l.map((x) => (!next && x.who === c.name ? { ...x, who: undefined } : x))])
      setNow(Date.now())
      return r
    } catch (x) {
      failed(x)
      return null
    }
  }

  const sum = useMemo(() => tally(campers ?? [], now), [campers, now])
  const found = useMemo(() => pick(campers ?? [], find, filter, order, now), [campers, find, filter, order, now])

  return (
    <main className="desk">
      <header>
        <h1>캠포리아 관리소</h1>
        <div className="row">
          <button id="desk-refresh" type="button" disabled={busy} onClick={() => void load()}>{busy ? '읽는 중…' : '새로 고침'}</button>
          <button type="button" onClick={() => onClose(null)}>나가기</button>
        </div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {campers && (
        <>
          <section className="sums" aria-label="요약">
            <div><b>{sum.all}</b>전체 캠퍼</div>
            <div><b>{sum.active}</b>7일 안에 활동</div>
            <div><b>{sum.fresh}</b>7일 안에 가입</div>
            <div><b>{size(sum.bytes)}</b>저장 공간 · 무료 1GB</div>
          </section>
          <section className="tools" aria-label="찾기">
            <input id="desk-find" type="search" placeholder="별명 찾기" aria-label="별명 찾기" value={find} onChange={(e) => { setFind(e.target.value); setShown(50) }} />
            <select aria-label="정렬" value={order} onChange={(e) => setOrder(e.target.value as Order)}>
              <option value="seen">최근 활동 순</option>
              <option value="new">최근 가입 순</option>
              <option value="name">이름 순</option>
            </select>
            <div className="chips">
              {(Object.keys(FILTERS) as Filter[]).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setShown(50) }}>{FILTERS[f].label}{f === 'suspended' && sum.suspended ? ` ${sum.suspended}` : ''}</button>
              ))}
            </div>
          </section>
          {waiting > 0 && <p className="hint">{busy ? `${waiting}명을 더 읽고 있어요…` : `${waiting}명은 아직 읽지 못했어요. 새로 고침해 주세요.`}</p>}
          {found.length ? (
            <ul className="campers">{found.slice(0, shown).map((c) => <CamperRow key={c.id} c={c} now={now} send={send} />)}</ul>
          ) : (
            <p className="empty">{campers.length ? '찾는 캠퍼가 없어요.' : '아직 가입한 캠퍼가 없어요.'}</p>
          )}
          {found.length > shown && <button type="button" className="more" onClick={() => setShown(shown + 50)}>{found.length - shown}명 더 보기</button>}
          {log.length > 0 && (
            <details className="log">
              <summary>관리 기록 {log.length}건</summary>
              <ol>{log.map((l, i) => <li key={`${l.at}-${i}`}><time>{new Date(l.at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}</time> {LOG_WORDS[l.what] ?? l.what}{l.who ? ` · ${l.who}` : ''}</li>)}</ol>
            </details>
          )}
          <p className="hint">일지의 글과 사진은 이 화면에 나오지 않아요. 로그인하지 않은 손님은 서버에 기록이 없어 보이지 않아요.</p>
        </>
      )}
    </main>
  )
}

export function Office() {
  const [pass, setPass] = useState(kept.get)
  const [said, setSaid] = useState<string | null>(null)
  const close = useCallback((why: string | null) => {
    kept.set(null)
    setSaid(why)
    setPass(null)
  }, [])
  if (!API) return <main className="gate"><p className="card">이 빌드에는 저장 서버가 연결되어 있지 않아요.</p></main>
  return pass ? <Desk pass={pass} onClose={close} /> : <Gate said={said} onOpen={(p) => { kept.set(p); setPass(p) }} />
}
