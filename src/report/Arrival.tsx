import { useEffect, useRef, useState } from 'react'
import { REPORT_YEAR } from './content'
import { buzz, Particles, useReducedMotion } from './effects'
import { vars } from './ui'
import './arrival.css'

const SPARKLES = Array.from({ length: 14 }, (_, i) => ({
  angle: (i / 14) * 360 + (i % 2) * 13,
  distance: 38 + ((i * 37) % 30),
  delay: (i % 7) * 70,
  size: 6 + ((i * 5) % 9),
}))

/** The envelope drops in and wobbles; 확인하기 breaks the seal, the letter slides out and fills the screen. */
export default function Arrival({ onOpen, onSkip }: { onOpen: () => void; onSkip: () => void }) {
  const [opening, setOpening] = useState(false)
  const reduced = useReducedMotion()
  const section = useRef<HTMLElement>(null)

  useEffect(() => {
    const landed = window.setTimeout(() => buzz([16, 70, 22]), reduced ? 0 : 1250)
    return () => clearTimeout(landed)
  }, [reduced])

  useEffect(() => {
    if (!opening) return
    const done = window.setTimeout(onOpen, reduced ? 350 : 1950)
    return () => clearTimeout(done)
  }, [opening, reduced, onOpen])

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
            <div className="rp-env-flap" />
            <div className="rp-env-seal">
              <span className="rp-seal-half left" />
              <span className="rp-seal-half right" />
              <span className="rp-seal-mark">🦁</span>
            </div>
          </div>
        </div>
      </div>
      <div className="rp-arrival-text">
        <h2 id="rp-arrival-title">📮 {REPORT_YEAR} 멋사 연말 보고서가 도착했어요</h2>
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
      {opening && <div className="rp-letter-zoom" aria-hidden="true" />}
      {opening && <Particles kind="confetti" className="rp-confetti" />}
    </section>
  )
}
