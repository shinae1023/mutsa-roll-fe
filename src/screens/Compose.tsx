import { useEffect, useRef, useState, type FormEvent } from 'react'
import { errorMessage, getRecipients } from '../api'
import { Badges, Status, useLoad } from '../components'
import { loadDraft, saveDraft, sentNotice, submitDraft, type Draft } from '../draft'
import { graphemeCount, isBlankContent, MAX_CONTENT_LENGTH } from '../text'
import { PART_LABEL, STATIONERY } from '../types'

export default function Compose({ authorId, recipientId }: { authorId: number; recipientId: number }) {
  const { data, error, reload } = useLoad(getRecipients)
  const recipient = data?.find((m) => m.id === recipientId)
  const [draft, setDraft] = useState<Draft>(() => loadDraft(authorId, recipientId))
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  // State updates are not immediate, so a double tap is stopped by this.
  const inFlight = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    saveDraft(authorId, recipientId, next)
  }

  const length = graphemeCount(draft.content)
  const tooLong = length > MAX_CONTENT_LENGTH
  const missing = [
    draft.stationery === null && '편지지',
    draft.anonymous === null && '익명/실명',
    isBlankContent(draft.content) && '내용',
  ].filter(Boolean)
  const ready = missing.length === 0 && !tooLong

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const { stationery, anonymous } = draft
    if (!ready || stationery === null || anonymous === null || inFlight.current) return
    inFlight.current = true
    setSending(true)
    setMessage(null)
    try {
      const result = await submitDraft(authorId, recipientId, { ...draft, stationery, anonymous })
      if (!mounted.current) return
      if (result.sent) {
        sentNotice.pending = true
        location.replace('#/mine')
        return
      }
      setDraft(result.draft)
      setMessage(
        '앞서 보낸 글이 이미 등록되어 있어요(내가 쓴 롤링페이퍼에서 확인). 지금 화면의 글은 아직 등록되지 않았어요. 한 장 더 보내려면 다시 등록해 주세요.',
      )
    } catch (failure) {
      setMessage(errorMessage(failure))
    }
    inFlight.current = false
    setSending(false)
  }

  const back = (
    <a className="button ghost back" href="#/people">
      ← 목록으로
    </a>
  )

  if (!recipient) {
    return (
      <>
        {back}
        <Status error={error} loading={!data} retry={reload} />
        {data && <p className="notice">이 사람에게는 쓸 수 없어요.</p>}
      </>
    )
  }

  return (
    <>
      {back}
      <h1 className="to">
        To. {recipient.name}
        {recipient.part && <span className="muted"> {PART_LABEL[recipient.part]}</span>} <Badges member={recipient} />
      </h1>
      <form onSubmit={submit}>
        <fieldset disabled={sending}>
          <legend>편지지</legend>
          <div className="choices three">
            {STATIONERY.map((s) => (
              <label key={s.id} className={`choice paper ${s.id}`}>
                <input
                  type="radio"
                  name="stationery"
                  checked={draft.stationery === s.id}
                  onChange={() => change({ stationery: s.id })}
                />
                <span aria-hidden="true">{s.icon}</span>
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={sending}>
          <legend>보내는 사람</legend>
          <div className="choices two">
            {[
              { value: false, label: '실명' },
              { value: true, label: '익명' },
            ].map((option) => (
              <label key={option.label} className="choice">
                <input
                  type="radio"
                  name="anonymous"
                  checked={draft.anonymous === option.value}
                  onChange={() => change({ anonymous: option.value })}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="field">
          내용
          {/* No maxLength: it counts UTF-16 units, not visible characters. */}
          <textarea
            className={`letter ${draft.stationery ?? ''}`}
            value={draft.content}
            onChange={(e) => change({ content: e.target.value })}
            rows={9}
            placeholder="따뜻한 마음을 적어 주세요"
            disabled={sending}
          />
        </label>
        <p className={tooLong ? 'counter over' : 'counter'}>
          {length} / {MAX_CONTENT_LENGTH}자
        </p>

        {message && (
          <p className="notice error" role="alert">
            {message}
          </p>
        )}
        <p className="muted small">등록한 롤링페이퍼는 수정하거나 삭제할 수 없어요.</p>
        {missing.length > 0 && <p className="muted small">{missing.join(', ')}을(를) 채워 주세요.</p>}
        <button type="submit" className="button primary" disabled={!ready || sending}>
          {sending ? '보내는 중…' : '등록하기'}
        </button>
      </form>
    </>
  )
}
