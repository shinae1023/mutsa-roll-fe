import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EVENTS, type ReportEvent } from './content'
import { preload, useReducedMotion } from './effects'
import { formatEventDate, memorySlides, photosOf, slideDurations } from './logic'
import { SlideView } from './Slides'
import { ProgressBars, TapZones, useArrowKeys, useStory } from './story'
import { CloseButton, colorsOf } from './ui'
import './player.css'

const OPEN_MS = 520
const CLOSE_MS = 380

function insetFrom(rect: DOMRect, box: DOMRect): string {
  const top = Math.max(0, rect.top - box.top)
  const left = Math.max(0, rect.left - box.left)
  const right = Math.max(0, box.right - rect.right)
  const bottom = Math.max(0, box.bottom - rect.bottom)
  return `inset(${top}px ${right}px ${bottom}px ${left}px round 26px)`
}

/**
 * One memory as a story: title, photos with slow zoom and pan, a collage, captions, and the next memory at the end.
 * Grows out of its card; tap right/left for next/previous, hold to pause, swipe down or ✕ to close.
 */
export default function Player({
  index,
  origin,
  closing,
  onClose,
  onClosed,
  onNext,
  onEnding,
}: {
  index: number
  origin: DOMRect | null
  closing: boolean
  onClose: () => void
  onClosed: () => void
  onNext: () => void
  onEnding: () => void
}) {
  const event = EVENTS[index]
  const next = EVENTS[index + 1] as ReportEvent | undefined
  const [slides] = useState(() => memorySlides(event.photos.length, event.captions))
  const [durations] = useState(() => slideDurations(slides))
  const [held, setHeld] = useState(false)
  const [dragging, setDragging] = useState(false)
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const date = formatEventDate(event.date)

  const continueOn = useCallback(() => (next ? onNext() : onEnding()), [next, onNext, onEnding])
  const story = useStory({ durations, paused: held || dragging || closing, onEnd: continueOn })
  useArrowKeys(() => story.go(-1), () => story.go(1))
  const current = slides[story.index]

  // The slide before stays underneath while the new one comes in.
  const [layers, setLayers] = useState<{ index: number; back: boolean }[]>([{ index: 0, back: false }])
  const shownIndex = useRef(0)
  useEffect(() => {
    const before = shownIndex.current
    if (before === story.index) return
    shownIndex.current = story.index
    setLayers([{ index: before, back: false }, { index: story.index, back: story.index < before }])
    const settle = window.setTimeout(() => setLayers([{ index: story.index, back: false }]), 900)
    return () => clearTimeout(settle)
  }, [story.index])

  // The next pictures (and the next memory's, near the end) load ahead.
  useEffect(() => {
    const urls = [1, 2].flatMap((k) => photosOf(slides[story.index + k]).map((p) => event.photos[p]))
    if (next && story.index >= slides.length - 3) urls.push(...next.photos.slice(0, 2))
    preload(urls)
  }, [story.index, slides, event, next])

  // Grows out of the card it was opened from.
  useLayoutEffect(() => {
    const el = root.current
    if (!el || !origin || reduced || typeof el.animate !== 'function') return
    const from = insetFrom(origin, el.getBoundingClientRect())
    el.animate([{ clipPath: from, opacity: 0.6 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }], {
      duration: OPEN_MS,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    })
  }, [origin, reduced])

  // Closing: back into its card if it was opened from one, otherwise shrinking away.
  useEffect(() => {
    if (!closing) return
    const el = root.current
    if (!el || reduced || typeof el.animate !== 'function') {
      onClosed()
      return
    }
    const box = el.getBoundingClientRect()
    const frames = origin
      ? [{ clipPath: `inset(0px 0px 0px 0px round 0px)`, opacity: 1 }, { clipPath: insetFrom(origin, box), opacity: 0.4 }]
      : [{ transform: el.style.transform || 'none', opacity: 1 }, { transform: 'scale(0.9)', opacity: 0 }]
    const animation = el.animate(frames, { duration: CLOSE_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' })
    let done = false
    const finish = () => {
      if (done) return
      done = true
      onClosed()
    }
    animation.finished.then(finish, finish)
    const fallback = window.setTimeout(finish, CLOSE_MS + 200)
    return () => clearTimeout(fallback)
  }, [closing, origin, reduced, onClosed])

  const drag = (dy: number | null) => {
    const el = root.current
    if (!el) return
    if (dy === null) {
      setDragging(false)
      el.style.transform = ''
      el.style.borderRadius = ''
      return
    }
    setDragging(true)
    el.style.transform = `translate3d(0, ${dy}px, 0) scale(${Math.max(0.82, 1 - dy / 1400).toFixed(4)})`
    el.style.borderRadius = `${Math.min(28, dy / 4)}px`
  }

  const srText =
    current.kind === 'title'
      ? `${event.title}, ${date}. ${event.subtitle}`
      : current.kind === 'next'
        ? next
          ? `다음 추억: ${next.title}`
          : '모든 추억을 봤어요. 엔딩 크레딧으로 이어져요'
        : (current.caption ?? `${event.title} 사진`)

  return (
    <section
      ref={root}
      className={`rp-phase rp-player${held ? ' is-held' : ''}${dragging ? ' is-dragging' : ''}`}
      style={colorsOf(event)}
      aria-label={`${event.title} 추억`}
      aria-roledescription="스토리"
    >
      <div className="rp-stage">
        {layers.map(({ index: i, back }) => (
          <SlideView
            key={i}
            slide={slides[i]}
            event={event}
            next={next}
            entering={layers.length > 1 && i === story.index}
            back={back}
            onNext={continueOn}
            onList={onClose}
          />
        ))}
      </div>
      <div className="rp-story-top">
        <ProgressBars count={durations.length} index={story.index} fillRef={story.fillRef} />
        <div className="rp-story-head">
          <span className="rp-story-label">
            <strong>{event.title}</strong>
            <span>{date}</span>
          </span>
          <CloseButton label="추억 닫기" onClick={onClose} />
        </div>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="story-text">
        {srText}
      </p>
      {current.kind !== 'next' && (
        <TapZones onPrev={() => story.go(-1)} onNext={() => story.go(1)} onHold={setHeld} onDrag={drag} onSwipeDown={onClose} />
      )}
    </section>
  )
}
