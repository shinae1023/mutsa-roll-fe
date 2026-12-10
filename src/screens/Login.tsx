import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage, login, type Session } from '../api'

export default function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [name, setName] = useState('')
  const [entryCode, setEntryCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onLogin(await login(name.trim(), entryCode.trim()))
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 401
          ? '이름 또는 입장코드가 올바르지 않아요.'
          : errorMessage(failure),
      )
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <div className="login-tree" aria-hidden="true">
        🎄
      </div>
      <h1>
        멋쟁이사자처럼 홍익대학교
        <br />
        롤링페이퍼
      </h1>
      <form className="panel" onSubmit={submit}>
        <label>
          이름
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" required />
        </label>
        <div>
          <label>
            입장코드
            <input
              value={entryCode}
              onChange={(e) => setEntryCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby="entry-code-hint"
              required
            />
          </label>
          <p className="hint" id="entry-code-hint">
            아기사자는 받은 입장코드로 처음 들어온 뒤 나만의 6자리 숫자 코드로 바꿔요
          </p>
        </div>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button primary" disabled={busy || !name.trim() || !entryCode.trim()}>
          {busy ? '들어가는 중…' : '입장하기'}
        </button>
      </form>
    </main>
  )
}
