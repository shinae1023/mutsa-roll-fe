import { useLayoutEffect, useRef, useState } from 'react'
import { getReveal } from '../api'
import { useLoad } from '../components'
import type { Member } from '../types'
import { CLUB_NAME, CREDITS, CREDIT_EXTRAS, EVENTS, REPORT_YEAR } from './content'
import { Particles, useReducedMotion } from './effects'
import { creditGroups, creditMoments, creditsDuration, endingAction, isRevealed } from './logic'
import { Burst, CloseButton } from './ui'
import './ending.css'

/**
 * End credits rolling up over a fireworks finale (the snow and glitter are the report's own air, see Ambience), then a
 * big gold thank-you and the way back into the rolling paper.
 */
export default function Ending({ member, onGo, onClose, onReplay }: { member: Member; onGo: (hash: string) => void; onClose: () => void; onReplay: () => void }) {
  const reveal = useLoad(getReveal)
  const reduced = useReducedMotion()
  const [stage, setStage] = useState<'credits' | 'final'>('credits')
  const viewport = useRef<HTMLDivElement>(null)
  const roll = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | null>(null)
  const groups = creditGroups(CREDITS, member.name)
  const action = endingAction(reveal.data ? isRevealed(reveal.data, Date.now()) : false)

  useLayoutEffect(() => {
    if (stage !== 'credits' || reduced) return
    const box = viewport.current
    const content = roll.current
    if (!box || !content || typeof content.animate !== 'function') {
      setStage('final')
      return
    }
    const start = Math.round(box.clientHeight * 0.55)
    const end = content.scrollHeight
    const run = content.animate([{ transform: `translate3d(0, ${start}px, 0)` }, { transform: `translate3d(0, ${-end}px, 0)` }], {
      duration: creditsDuration(start + end),
      easing: 'linear',
      fill: 'forwards',
    })
    animation.current = run
    run.finished.then(
      () => setStage('final'),
      () => {},
    )
    return () => run.cancel()
  }, [stage, reduced])

  const credits = (
    <div className="rp-roll" ref={roll}>
      <p className="rp-credit-line rp-credit-year">
        <span className="rp-foil">{REPORT_YEAR}</span>
        <span className="rp-credit-sparkle" aria-hidden="true">
          ✨
        </span>
      </p>
      <p className="rp-credit-line rp-credit-club">{CLUB_NAME}</p>
      {groups.map((group) => (
        <section key={group.title} className="rp-credit-group">
          <h3 className="rp-credit-line">
            <span className="rp-foil">{group.title}</span>
          </h3>
          {group.parts.map((part) => (
            <div key={part.part ?? group.title} className="rp-credit-part">
              {part.part && <p className="rp-credit-line rp-credit-role">{part.part}</p>}
              <ul className="rp-credit-names">
                {part.names.map((n) => (
                  <li key={n.name} className={n.me ? 'rp-credit-line me' : 'rp-credit-line'}>
                    {n.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
      <section className="rp-credit-group">
        <h3 className="rp-credit-line">
          <span className="rp-foil">함께한 순간들</span>
        </h3>
        <ul>
          {creditMoments(EVENTS, CREDIT_EXTRAS).map((moment) => (
            <li key={moment.title} className="rp-credit-line rp-credit-moment">
              {moment.title}
              <span className="rp-credit-date">{moment.date}</span>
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
      <div className="rp-final-message">
        <p className="rp-final-text rp-foil">
          1년 동안 고마웠어요
          <br />
          항상 응원합니다
        </p>
        <Burst delay={500} reach={150} rays={16} />
        <Burst delay={1100} reach={110} rays={10} className="late" />
      </div>
      <button type="button" className="rp-cta" onClick={() => onGo(action.hash)}>
        {action.label}
      </button>
      <button type="button" className="rp-ghost" onClick={onReplay}>
        추억 다시 보기
      </button>
    </div>
  )
}
