import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { adminErrorMessage, getRevealSetting, resetRevealAt, setRevealAt, type RevealSetting } from '../api'
import { Status, useLoad } from '../components'
import { formatRemaining } from '../countdown'
import { confirmRevealChange, confirmRevealReset, formatKst, fromKstInputs, toKstInputs } from '../reveal'

/** The president's page: when the trees open. Only reachable for the president (see screenOf), refused by the server otherwise. */
export default function Admin() {
  const { data, error, reload } = useLoad(getRevealSetting)
  // What the server answered to the last change; newer than what was loaded when the page opened.
  const [changed, setChanged] = useState<RevealSetting | null>(null)
  const setting = changed ?? data

  return (
    <>
      <h1>⚙️ 트리 공개 시각</h1>
      <p className="muted center intro">대표만 보는 화면이에요. 바꾸면 모두의 트리에 바로 적용돼요.</p>
      <Status error={error} loading={!setting} retry={reload} />
      {setting && (
        <>
          <Current setting={setting} />
          <RevealForm key={setting.revealAt} setting={setting} onChanged={setChanged} />
        </>
      )}
    </>
  )
}

/** The server's clock now, from the phone's: how far apart they were when the setting arrived. */
function useServerNow(setting: RevealSetting): () => number {
  const offset = useMemo(() => Date.parse(setting.now) - Date.now(), [setting])
  return () => Date.now() + offset
}

/** The reveal time in force, whether it is the default, and the time left until then. */
function Current({ setting }: { setting: RevealSetting }) {
  const serverNow = useServerNow(setting)
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  const revealAt = Date.parse(setting.revealAt)
  const remaining = revealAt - serverNow()

  return (
    <section className="admin-current" aria-label="지금 공개 시각">
      <p className="admin-label">지금 공개 시각</p>
      <p className="admin-time">{formatKst(revealAt)}</p>
      <p className="admin-default">
        {setting.overridden ? (
          <>
            <span className="tag changed">변경됨</span> · 기본값: {formatKst(Date.parse(setting.defaultRevealAt))}
          </>
        ) : (
          <span className="tag">기본값</span>
        )}
      </p>
      {remaining > 0 ? (
        <p className="countdown-time" aria-label="공개까지 남은 시간">
          {formatRemaining(remaining)}
        </p>
      ) : (
        <p className="admin-open">🎄 이미 공개됐어요</p>
      )}
    </section>
  )
}

type Pending = { message: string; confirmLabel: string; run: () => Promise<RevealSetting> }

/** A new time, typed as Korean time whatever the phone's zone, saved only after the president confirms what it does. */
function RevealForm({ setting, onChanged }: { setting: RevealSetting; onChanged: (setting: RevealSetting) => void }) {
  const serverNow = useServerNow(setting)
  const initial = useMemo(() => toKstInputs(Date.parse(setting.revealAt)), [setting.revealAt])
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const next = fromKstInputs(date, time)
  const current = Date.parse(setting.revealAt)
  const unchanged = next !== null && Date.parse(next) === current

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (next === null || unchanged || busy) return
    setError(null)
    setPending({
      message: confirmRevealChange(Date.parse(next), current, serverNow()),
      confirmLabel: '바꾸기',
      run: () => setRevealAt(next),
    })
  }

  const reset = () => {
    if (busy) return
    setError(null)
    setPending({
      message: confirmRevealReset(Date.parse(setting.defaultRevealAt), current, serverNow()),
      confirmLabel: '되돌리기',
      run: resetRevealAt,
    })
  }

  const confirm = async () => {
    if (!pending || busy) return
    setBusy(true)
    try {
      const result = await pending.run()
      setPending(null)
      setBusy(false)
      onChanged(result)
    } catch (failure) {
      setPending(null)
      setBusy(false)
      setError(adminErrorMessage(failure))
    }
  }

  return (
    <>
      <form className="admin-form" onSubmit={save}>
        <h2>새 공개 시각</h2>
        <div className="admin-inputs">
          <label className="field">
            날짜
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={busy} />
          </label>
          <label className="field">
            시각
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required disabled={busy} />
          </label>
        </div>
        <p className="hint">한국 시간 기준이에요. 이미 지난 시각으로 정하면 바로 트리가 열려요.</p>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button primary" disabled={next === null || unchanged || busy}>
          저장
        </button>
      </form>
      {setting.overridden && (
        <button type="button" className="button wide admin-reset" onClick={reset} disabled={busy}>
          기본값으로 되돌리기
        </button>
      )}
      {pending && (
        <ConfirmDialog
          message={pending.message}
          confirmLabel={pending.confirmLabel}
          busy={busy}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  )
}

/** Asks before a change that affects everyone; the message says what will happen. */
function ConfirmDialog({
  message,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  message: string
  confirmLabel: string
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [])

  return (
    <dialog
      ref={ref}
      className="card-dialog confirm-dialog"
      aria-label="공개 시각 변경 확인"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <article>
        <p className="confirm-message">{message}</p>
        <div className="confirm-actions">
          <button type="button" className="button ghost" onClick={onCancel} disabled={busy}>
            취소
          </button>
          <button type="button" className="button primary" onClick={onConfirm} disabled={busy}>
            {busy ? '잠시만요…' : confirmLabel}
          </button>
        </div>
      </article>
    </dialog>
  )
}
