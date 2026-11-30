import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, changeCode, errorMessage, type Session } from '../api'
import { confirmProblem, entryCodeProblem, isValidEntryCode } from '../entryCode'

/**
 * A 아기사자 who logged in with the code they were given replaces it with their own six-digit code. Shown instead of
 * the app until that is done; the only other way out is logging out.
 */
export default function ChangeCode({
  session,
  onChanged,
  onLogout,
}: {
  session: Session
  onChanged: (session: Session) => void
  onLogout: () => void
}) {
  const [code, setCode] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // State updates are not immediate, so a double tap is stopped by this.
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  const codeProblem = entryCodeProblem(code)
  const repeatProblem = codeProblem ? null : confirmProblem(code, confirm)
  const ready = isValidEntryCode(code) && code === confirm

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setMessage(null)
    try {
      onChanged(await changeCode(code))
      return
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : -1
      const reason = failure instanceof ApiError ? failure.reason : undefined
      setMessage(
        status === 400
          ? (reason ?? '코드는 첫 자리가 0이 아닌 6자리 숫자로 정해 주세요.')
          : status === 409
            ? (reason ?? '이 코드는 쓸 수 없어요. 다른 코드를 골라 주세요.')
            : status === 403
              ? (reason ?? '입장코드는 아기사자만 바꿀 수 있어요.')
              : errorMessage(failure),
      )
    }
    inFlight.current = false
    setBusy(false)
  }

  return (
    <main className="login">
      <div className="login-tree" aria-hidden="true">
        🎁
      </div>
      <h1 ref={heading} tabIndex={-1} className="focus-target">
        입장코드 바꾸기
      </h1>
      <form className="panel setup" onSubmit={submit}>
        <p className="setup-intro">
          <strong>{session.member.name}</strong> 님, 처음 오셨네요! 앞으로 로그인할 때 쓸 6자리 숫자 코드를 정해
          주세요. (첫 자리는 0 불가)
        </p>

        <fieldset disabled={busy}>
          <label>
            새 코드
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              spellCheck={false}
              aria-invalid={codeProblem ? true : undefined}
              aria-describedby="code-problem"
            />
          </label>
          <p className="field-error" id="code-problem" aria-live="polite">
            {codeProblem}
          </p>

          <label>
            새 코드 확인
            <input
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              spellCheck={false}
              aria-invalid={repeatProblem ? true : undefined}
              aria-describedby="confirm-problem"
            />
          </label>
          <p className="field-error" id="confirm-problem" aria-live="polite">
            {repeatProblem}
          </p>
        </fieldset>

        <p className="muted small">코드를 잊어버리면 운영진에게 말해 주세요.</p>
        {message && (
          <p className="notice error" role="alert">
            {message}
          </p>
        )}
        <button type="submit" className="button primary" disabled={!ready || busy}>
          {busy ? '바꾸는 중…' : '이 코드로 바꾸기'}
        </button>
        <button type="button" className="button ghost wide" onClick={onLogout} disabled={busy}>
          로그아웃
        </button>
      </form>
    </main>
  )
}
