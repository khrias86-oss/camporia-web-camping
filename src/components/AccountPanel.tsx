import { type FormEvent, useState } from 'react'
import { useAccountStore } from '../cloud/account'

const ago = (t: number) => {
  const min = Math.floor((Date.now() - t) / 60_000)
  return min < 1 ? '방금' : min < 60 ? `${min}분 전` : `${Math.floor(min / 60)}시간 전`
}

/** Sign up, sign in, and see whether this camp has reached the other devices. Shows nothing without a save server. */
export function AccountPanel() {
  const { enabled, name, busy, syncing, lastSync, error, signUp, logIn, logOut, removeAccount, temporary, changePassword, syncNow, clearError } = useAccountStore()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [nick, setNick] = useState('')
  const [password, setPassword] = useState('')
  const [leaving, setLeaving] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [next, setNext] = useState('')
  if (!enabled) return null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void (mode === 'login' ? logIn(nick, password) : signUp(nick, password)).then((ok) => ok && setPassword(''))
  }

  return (
    <section className="account-panel" aria-label="계정">
      <div className="modal-section-label">내 캠프 계정</div>
      {name ? (
        <>
          <div className="act-btn" style={{ cursor: 'default' }}>
            <span>
              <strong>{name}</strong>님
              <small aria-live="polite">{syncing ? '맞추는 중이에요…' : lastSync ? `${ago(lastSync)} 모든 기기와 맞췄어요` : '이 기기에 저장돼 있어요'}</small>
            </span>
            <button id="btn-sync-now" type="button" className="dock-action-btn" disabled={syncing} onClick={() => void syncNow()}>
              지금 맞추기
            </button>
          </div>
          {temporary && !renewing && <p className="account-error">임시 비밀번호로 들어왔어요. 나만 아는 비밀번호로 바꿔 주세요.</p>}
          {renewing ? (
            <form
              className="account-form"
              onSubmit={(e) => {
                e.preventDefault()
                void changePassword(password, next).then((ok) => {
                  if (!ok) return
                  setPassword('')
                  setNext('')
                  setRenewing(false)
                })
              }}
            >
              <input id="account-old" className="journal-input" type="password" autoComplete="current-password" maxLength={128} placeholder="지금 비밀번호" aria-label="지금 비밀번호" value={password} onChange={(e) => setPassword(e.target.value)} />
              <input id="account-new" className="journal-input" type="password" autoComplete="new-password" minLength={8} maxLength={128} placeholder="새 비밀번호 (8자 이상)" aria-label="새 비밀번호" value={next} onChange={(e) => setNext(e.target.value)} />
              <div className="account-row">
                <button type="button" className="dock-action-btn" onClick={() => setRenewing(false)}>
                  그만두기
                </button>
                <button id="btn-new-password" type="submit" className="dock-action-btn" disabled={busy || !password || next.length < 8}>
                  비밀번호 바꾸기
                </button>
              </div>
            </form>
          ) : leaving ? (
            <form
              className="account-form"
              onSubmit={(e) => {
                e.preventDefault()
                void removeAccount(password).then((ok) => {
                  if (!ok) return
                  setPassword('')
                  setLeaving(false)
                })
              }}
            >
              <p>서버에 있는 계정과 저장이 지워지고 되돌릴 수 없어요. 이 기기의 캠프는 남아요.</p>
              <input className="journal-input" type="password" autoComplete="current-password" placeholder="비밀번호" aria-label="비밀번호" value={password} onChange={(e) => setPassword(e.target.value)} />
              <div className="account-row">
                <button type="button" className="dock-action-btn" onClick={() => setLeaving(false)}>
                  그만두기
                </button>
                <button type="submit" className="dock-action-btn danger" disabled={busy || !password}>
                  계정 지우기
                </button>
              </div>
            </form>
          ) : (
            <div className="account-row">
              <button id="btn-log-out" type="button" className="dock-action-btn" disabled={syncing} onClick={() => void logOut()}>
                로그아웃
              </button>
              <button id="btn-renew" type="button" className="account-link" onClick={() => setRenewing(true)}>
                비밀번호 바꾸기
              </button>
              <button type="button" className="account-link" onClick={() => setLeaving(true)}>
                계정 지우기
              </button>
            </div>
          )}
        </>
      ) : (
        <form className="account-form" onSubmit={submit}>
          <p>
            {mode === 'login'
              ? '장비 배치·동물 친구·일지·옷차림이 휴대폰, 패드, PC에서 그대로 이어져요.'
              : '비밀번호를 잊으면 스스로 찾을 방법이 없어요. 다른 곳에서 쓰지 않는 비밀번호로 정해 주세요.'}
          </p>
          <input id="account-name" className="journal-input" autoComplete="username" autoCapitalize="none" maxLength={16} placeholder="별명 (2~16자)" aria-label="별명" value={nick} onChange={(e) => setNick(e.target.value)} />
          <input
            id="account-password"
            className="journal-input"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            maxLength={128}
            placeholder={mode === 'login' ? '비밀번호' : '비밀번호 (8자 이상)'}
            aria-label="비밀번호"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === 'signup' && (
            <p className="account-note">
              서버에는 별명, 알아볼 수 없게 바꾼 비밀번호, 캠프 저장(일지 글과 사진 포함)만 보관해요. 운영자는 별명, 이용한 날짜, 장비·일지·사진의 개수를 볼 수 있어요. 계정을 지우면 바로 함께 지워져요. 만 14세 미만은 보호자가 대신 만들어 주세요.
            </p>
          )}
          <button id="btn-account-submit" type="submit" className="act-btn primary" disabled={busy || !nick.trim() || !password}>
            <span>{busy ? '잠시만요…' : mode === 'login' ? '로그인' : '새 계정 만들기'}</span>
          </button>
          <button
            id="btn-account-switch"
            type="button"
            className="account-link"
            onClick={() => {
              clearError()
              setMode(mode === 'login' ? 'signup' : 'login')
            }}
          >
            {mode === 'login' ? '처음이에요 · 새 계정 만들기' : '이미 계정이 있어요 · 로그인'}
          </button>
        </form>
      )}
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
