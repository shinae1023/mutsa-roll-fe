import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { REPORT_YEAR } from './content'
import { buzz, useReducedMotion } from './effects'
import { Ribbon } from './Ribbon'
import { vars } from './ui'
import './arrival.css'

const SPARKLES = Array.from({ length: 14 }, (_, i) => ({
  angle: (i / 14) * 360 + (i % 2) * 13,
  distance: 38 + ((i * 37) % 30),
  delay: (i % 7) * 70,
  size: 6 + ((i * 5) % 9),
}))

/** When the letter, grown as big as it gets, bursts (ms after 확인하기); the first slide comes right after. */
export const BURST_MS = 2000
const OPEN_MS = BURST_MS + 150

/**
 * The envelope drops in and wobbles. 확인하기: the satin bow comes untied, the flap opens and the letter rises out, then keeps
 * growing towards you, trembling and glowing ever brighter, until it bursts in a flash (the shards fly on over the
 * first slide, see Report).
 */
export default function Arrival({ onOpen, onSkip }: { onOpen: () => void; onSkip: () => void }) {
  const [opening, setOpening] = useState(false)
  const reduced = useReducedMotion()
  const section = useRef<HTMLElement>(null)
  const grow = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const landed = window.setTimeout(() => buzz([16, 70, 22]), reduced ? 0 : 1250)
    return () => clearTimeout(landed)
  }, [reduced])

  useEffect(() => {
    if (!opening) return
    const rumble = reduced ? 0 : window.setTimeout(() => buzz([10, 30, 14, 30, 20]), 1300)
    const bang = reduced ? 0 : window.setTimeout(() => buzz([60]), BURST_MS)
    const done = window.setTimeout(onOpen, reduced ? 350 : OPEN_MS)
    return () => [rumble, bang, done].forEach((t) => clearTimeout(t))
  }, [opening, reduced, onOpen])

  // As it grows, the letter also comes to the middle of the screen, where it bursts.
  useLayoutEffect(() => {
    const box = section.current
    const letter = grow.current
    if (!opening || !box || !letter) return
    const b = box.getBoundingClientRect()
    const l = letter.getBoundingClientRect()
    letter.style.setProperty('--to-middle', `${Math.round(b.top + b.height * 0.45 - (l.top + l.height / 2))}px`)
  }, [opening])

  return (
    <section ref={section} className={opening ? 'rp-phase rp-arrival is-opening' : 'rp-phase rp-arrival'} aria-labelledby="rp-arrival-title">
      <div className="rp-stars" aria-hidden="true" />
      <div className="rp-arrival-stage" aria-hidden="true">
        <div className="rp-sparkles">
          {SPARKLES.map((s, i) => (
            <span
              key={i}
              className="rp-sparkle"
              style={vars({ '--a': `${s.angle}deg`, '--d': `${s.distance}cqw`, '--t': `${s.delay}ms`, '--s': `${s.size}px` })}
            />
          ))}
        </div>
        <div className="rp-envelope-drop">
          <div className="rp-envelope">
            <div className="rp-env-back" />
            <div className="rp-env-letter">
              <span>{REPORT_YEAR}</span>
              <strong>멋사 연말 보고서</strong>
            </div>
            <div className="rp-env-front" />
            <div className="rp-env-flapper">
              <div className="rp-env-flap-edge" />
              <div className="rp-env-flap" />
            </div>
            <Ribbon />
          </div>
        </div>
        {opening && (
          <div className="rp-grow-wrap" ref={grow}>
            <div className="rp-grow-halo" />
            <div className="rp-grow-glow" />
            <div className="rp-sparkles rp-gather-in">
              {SPARKLES.map((s, i) => (
                <span
                  key={i}
                  className="rp-sparkle"
                  style={vars({ '--a': `${s.angle + 11}deg`, '--d': `${s.distance + 20}cqw`, '--t': `${1150 + s.delay * 1.5}ms`, '--s': `${s.size + 4}px` })}
                />
              ))}
            </div>
            <div className="rp-grow-pop">
              <div className="rp-grow">
                <div className="rp-grow-card">
                  <span>{REPORT_YEAR}</span>
                  <strong>멋사 연말 보고서</strong>
                  <i>✦</i>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="rp-arrival-text">
        <h2 id="rp-arrival-title">
          📮 <span className="rp-foil">{REPORT_YEAR} 멋사 연말 보고서가 도착했어요</span>
        </h2>
        <button
          type="button"
          className="rp-cta"
          onClick={() => {
            if (opening) return
            buzz([12])
            setOpening(true)
          }}
        >
          확인하기
        </button>
        <button type="button" className="rp-skip" onClick={onSkip}>
          나중에 볼게요
        </button>
      </div>
      {opening && <div className="rp-arrival-flash" aria-hidden="true" />}
    </section>
  )
}
