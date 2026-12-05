import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CLUB_NAME, EVENTS, REPORT_YEAR } from './content'
import { useReducedMotion } from './effects'
import { formatEventDate } from './logic'
import { Letters } from './story'
import { CloseButton, colorsOf, vars } from './ui'
import './memories.css'

/**
 * 추억, like the Photos app: big cards in a column, the one in the middle a little larger, photos moving slower than
 * the page, and titles rising letter by letter as each card comes into view.
 */
export default function Memories({
  enter,
  returnTo,
  scroll,
  shownTitles,
  onPlay,
  onEnding,
  onClose,
}: {
  enter: boolean
  returnTo: number | null
  scroll: { current: number }
  shownTitles: Set<number>
  onPlay: (index: number, rect: DOMRect) => void
  onEnding: () => void
  onClose: () => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(() => new Set(shownTitles))

  // Back from a memory: the same place in the list, with the card just watched in view.
  useLayoutEffect(() => {
    const box = scroller.current!
    box.scrollTop = scroll.current
    if (returnTo === null) return
    const card = cards.current[returnTo]
    if (!card) return
    const c = card.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (c.top < b.top + 60 || c.bottom > b.bottom) box.scrollTop += c.top - b.top - (b.height - c.height) / 2
  }, [returnTo, scroll])

  // Scale and parallax follow the scroll, once per frame at most.
  useEffect(() => {
    const box = scroller.current!
    let frame = 0
    const update = () => {
      frame = 0
      scroll.current = box.scrollTop
      if (reduced) return
      const b = box.getBoundingClientRect()
      const middle = b.top + b.height / 2
      for (const card of cards.current) {
        if (!card) continue
        const c = card.getBoundingClientRect()
        const d = (c.top + c.height / 2 - middle) / b.height
        const near = 1 - Math.min(1, Math.abs(d) * 1.6)
        card.style.transform = `scale(${(0.965 + 0.035 * near).toFixed(4)})`
        // The card in the middle catches the light (a shine runs across its frame, see memories.css).
        const centered = Math.abs(d) < 0.14
        if (centered !== (card.dataset.center === 'true')) card.dataset.center = String(centered)
        const photo = card.querySelector<HTMLElement>('.rp-card-photo')
        if (photo) photo.style.transform = `translate3d(0, ${(-d * 34).toFixed(1)}px, 0)`
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    box.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      box.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [reduced, scroll])

  // Titles rise in once, when their card comes into view.
  useEffect(() => {
    if (typeof IntersectionObserver !== 'function') {
      setShown(new Set(EVENTS.map((_, i) => i)))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.index))
        if (seen.length === 0) return
        for (const i of seen) shownTitles.add(i)
        setShown(new Set(shownTitles))
      },
      { root: scroller.current, threshold: 0.35 },
    )
    for (const card of cards.current) if (card) observer.observe(card)
    return () => observer.disconnect()
  }, [shownTitles])

  return (
    <section className={enter ? 'rp-phase rp-memories is-entering' : 'rp-phase rp-memories'} aria-labelledby="rp-memories-title">
      <div className="rp-list-bar">
        <CloseButton label="보고서 닫기" onClick={onClose} />
      </div>
      <div className="rp-list" ref={scroller}>
        <header className="rp-list-head">
          <p className="rp-kicker">
            {REPORT_YEAR} · {CLUB_NAME}
          </p>
          <div className="rp-list-title">
            <span className="rp-list-star a" aria-hidden="true">✦</span>
            <h2 id="rp-memories-title" className="rp-foil">
              추억
            </h2>
            <span className="rp-list-star b" aria-hidden="true">✧</span>
            <span className="rp-list-star c" aria-hidden="true">✦</span>
          </div>
        </header>
        <ul className="rp-cards">
          {EVENTS.map((event, i) => {
            const date = formatEventDate(event.date)
            return (
              <li key={event.slug} style={vars({ '--n': i })}>
                <button
                  type="button"
                  ref={(el) => {
                    cards.current[i] = el
                  }}
                  data-index={i}
                  className={shown.has(i) ? 'rp-card is-in' : 'rp-card'}
                  style={colorsOf(event)}
                  aria-label={`${event.title}, ${date} 추억 보기`}
                  onClick={(e) => onPlay(i, e.currentTarget.getBoundingClientRect())}
                >
                  <span className="rp-card-photo">
                    {event.photos[0] && <img src={event.photos[0]} alt={`${event.title} 사진 1`} decoding="async" loading={i < 2 ? 'eager' : 'lazy'} />}
                  </span>
                  <span className="rp-card-shade" />
                  <span className="rp-card-frame" aria-hidden="true" />
                  <span className="rp-card-shine" aria-hidden="true" />
                  <span className="rp-card-text">
                    <span className="rp-card-star" aria-hidden="true">
                      ✦
                    </span>
                    <span className="rp-card-title">
                      <Letters text={event.title} step={40} />
                    </span>
                    <span className="rp-card-date">{date}</span>
                  </span>
                  <span className="rp-play" aria-hidden="true">
                    ▶
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" className="rp-cta rp-to-ending" onClick={onEnding}>
          🎬 엔딩 크레딧 보기
        </button>
      </div>
    </section>
  )
}
