import { useEffect, useRef, useState, type FormEvent } from 'react'
import { errorMessage, getRecipients, getReveal } from '../api'
import { Badges, Status, useLoad } from '../components'
import { loadDraft, saveDraft, sentNotice, submitDraft, type Draft, type DraftTarget } from '../draft'
import { publicLetterHint } from '../reveal'
import { graphemeCount, isBlankContent, MAX_CONTENT_LENGTH } from '../text'
import { PART_LABEL, STATIONERY } from '../types'

/** Writing to one member, or to everyone (target 'all': a letter for the public tree). */
export default function Compose({ authorId, target }: { authorId: number; target: DraftTarget }) {
  const { data, error, reload } = useLoad(getRecipients)
  const reveal = useLoad(getReveal).data
  const recipient = target === 'all' ? undefined : data?.find((m) => m.id === target)
  const [draft, setDraft] = useState<Draft>(() => loadDraft(authorId, target))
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
    saveDraft(authorId, target, next)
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
      const result = await submitDraft(authorId, target, { ...draft, stationery, anonymous })
      if (!mounted.current) return
      if (result.sent) {
        sentNotice.pending = true
        location.replace('#/mine')
        return
      }
      setDraft(result.draft)
      setMessage(
        '앞서 보낸 글이 이미 등록되어 있어요(내가 쓴 편지에서 확인). 지금 화면의 글은 아직 등록되지 않았어요. 한 장 더 보내려면 다시 등록해 주세요.',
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

  if (target !== 'all' && !recipient) {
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
      {recipient ? (
        <h1 className="to">
          To. {recipient.name}
          <span className="muted"> {PART_LABEL[recipient.part]}</span> <Badges member={recipient} />
        </h1>
      ) : (
        <>
          <h1 className="to">🌲 공용 트리에 걸기</h1>
          <p className="notice to-all-hint">{publicLetterHint(reveal ? Date.parse(reveal.revealAt) : null)}</p>
        </>
      )}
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
        {missing.length > 0 && <p className="muted small">{missing.join(', ')}을(를) 채워 주세요.</p>}
        <button type="submit" className="button primary" disabled={!ready || sending}>
          {sending ? '보내는 중…' : '등록하기'}
        </button>
      </form>
    </>
  )
}
