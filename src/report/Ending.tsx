import { useLayoutEffect, useRef, useState } from 'react'
import { getRecipients, getReveal } from '../api'
import { useLoad } from '../components'
import { Snowfall } from '../Snowfall'
import type { Member } from '../types'
import { CLUB_NAME, EVENTS, REPORT_YEAR } from './content'
import { Particles, useReducedMotion } from './effects'
import { creditGroups, creditsDuration, endingAction, isRevealed } from './logic'
import { CloseButton } from './ui'
import './ending.css'

/** End credits rolling up over fireworks and snow, then a thank-you and the way back into the rolling paper. */
export default function Ending({ member, onGo, onClose, onReplay }: { member: Member; onGo: (hash: string) => void; onClose: () => void; onReplay: () => void }) {
  const recipients = useLoad(getRecipients)
  const reveal = useLoad(getReveal)
  const reduced = useReducedMotion()
  const [stage, setStage] = useState<'credits' | 'final'>('credits')
  const viewport = useRef<HTMLDivElement>(null)
  const roll = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | null>(null)
  const groups = creditGroups(recipients.data ?? [], member)
  const ready = recipients.data !== null || recipients.error !== null
  const action = endingAction(reveal.data ? isRevealed(reveal.data, Date.now()) : false)

  useLayoutEffect(() => {
    if (stage !== 'credits' || !ready || reduced) return
    const box = viewport.current
    const content = roll.current
    if (!box || !content || typeof content.animate !== 'function') {
      setStage('final')
      return
    }
    const lines = content.querySelectorAll('.rp-credit-line').length
    const end = content.scrollHeight
    const run = content.animate([{ transform: `translate3d(0, ${Math.round(box.clientHeight * 0.55)}px, 0)` }, { transform: `translate3d(0, ${-end}px, 0)` }], {
      duration: creditsDuration(lines),
      easing: 'linear',
      fill: 'forwards',
    })
    animation.current = run
    run.finished.then(
      () => setStage('final'),
      () => {},
    )
    return () => run.cancel()
  }, [stage, ready, reduced])

  const credits = (
    <div className="rp-roll" ref={roll}>
      <p className="rp-credit-line rp-credit-year">{REPORT_YEAR}</p>
      <p className="rp-credit-line rp-credit-club">{CLUB_NAME}</p>
      {groups.map((group) => (
        <section key={group.title} className="rp-credit-group">
          <h3 className="rp-credit-line">{group.title}</h3>
          <ul>
            {group.names.map((n) => (
              <li key={n.id} className={n.me ? 'rp-credit-line me' : 'rp-credit-line'}>
                {n.name}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="rp-credit-group">
        <h3 className="rp-credit-line">함께한 순간들</h3>
        <ul>
          {EVENTS.map((event) => (
            <li key={event.slug} className="rp-credit-line">
              {event.title}
            </li>
          ))}
        </ul>
      </section>
      <p className="rp-credit-line rp-credit-and">그리고, 이 페이지를 보고 있는 당신 🦁</p>
    </div>
  )

  return (
    <section className={`rp-phase rp-ending is-${reduced ? 'still' : stage}`} aria-label="엔딩 크레딧">
      <div className="rp-ending-sky" aria-hidden="true" />
      <Particles kind="fireworks" className="rp-fireworks" />
      <Snowfall />
      {reduced ? (
        <div className="rp-ending-scroll">
          {credits}
          <Final action={action} onGo={onGo} onReplay={onReplay} />
        </div>
      ) : stage === 'credits' ? (
        <div className="rp-credits" ref={viewport}>
          {credits}
        </div>
      ) : (
        <div className="rp-ending-final">
          <Final action={action} onGo={onGo} onReplay={onReplay} />
        </div>
      )}
      <div className="rp-ending-top">
        {!reduced && stage === 'credits' && (
          <button
            type="button"
            className="rp-text-button"
            onClick={() => {
              animation.current?.cancel()
              setStage('final')
            }}
          >
            건너뛰기
          </button>
        )}
        <CloseButton label="보고서 닫기" onClick={onClose} />
      </div>
    </section>
  )
}

function Final({ action, onGo, onReplay }: { action: { label: string; hash: string }; onGo: (hash: string) => void; onReplay: () => void }) {
  return (
    <div className="rp-final">
      <p className="rp-final-text">
        고마웠어요,
        <br />
        내년에도 함께해요 🦁
      </p>
      <button type="button" className="rp-cta" onClick={() => onGo(action.hash)}>
        {action.label}
      </button>
      <button type="button" className="rp-ghost" onClick={onReplay}>
        추억 다시 보기
      </button>
    </div>
  )
}
