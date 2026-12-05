import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { countUp, fillOf, stepStory, tick, type StoryClock } from './logic'
import { useReducedMotion } from './effects'
import './story.css'

/**
 * Slides that move on by themselves (Instagram stories): the clock runs on animation frames, stands still while
 * paused or while the page is hidden, and fills the progress bars directly, so nothing re-renders 60 times a second.
 */
export function useStory({ durations, paused, onEnd }: { durations: number[]; paused: boolean; onEnd: () => void }) {
  const [index, setIndex] = useState(0)
  const clock = useRef<StoryClock>({ index: 0, elapsed: 0 })
  const fills = useRef<(HTMLElement | null)[]>([])
  const ended = useRef(false)
  const live = useRef({ durations, paused, onEnd })
  live.current = { durations, paused, onEnd }

  const paint = useCallback(() => {
    const { durations } = live.current
    fills.current.forEach((fill, i) => {
      if (fill) fill.style.transform = `scaleX(${fillOf(i, clock.current, durations)})`
    })
  }, [])

  const finish = useCallback(() => {
    if (ended.current) return
    ended.current = true
    live.current.onEnd()
  }, [])

  useEffect(() => {
    let frame = 0
    let last = 0
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop)
      const dt = last === 0 ? 0 : time - last
      last = time
      if (live.current.paused || ended.current || document.visibilityState !== 'visible') return
      const next = tick(clock.current, dt, live.current.durations)
      const moved = next.index !== clock.current.index
      clock.current = { index: next.index, elapsed: next.elapsed }
      paint()
      if (moved) setIndex(next.index)
      if (next.ended) finish()
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [paint, finish])

  const go = useCallback(
    (delta: 1 | -1) => {
      if (ended.current) return
      const step = stepStory(clock.current.index, delta, live.current.durations.length)
      if (step.ended) {
        clock.current = { index: step.index, elapsed: live.current.durations[step.index] ?? 0 }
        paint()
        finish()
        return
      }
      clock.current = { index: step.index, elapsed: 0 }
      paint()
      setIndex(step.index)
    },
    [paint, finish],
  )

  const fillRef = useCallback(
    (i: number) => (el: HTMLElement | null) => {
      fills.current[i] = el
      if (el) el.style.transform = `scaleX(${fillOf(i, clock.current, live.current.durations)})`
    },
    [],
  )

  return { index, go, fillRef }
}

export function ProgressBars({ count, index, fillRef }: { count: number; index: number; fillRef: (i: number) => (el: HTMLElement | null) => void }) {
  return (
    <div className="rp-bars" data-testid="story-progress" data-current={index} data-count={count} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="rp-bar">
          <span className="rp-bar-fill" ref={fillRef(i)} />
        </span>
      ))}
    </div>
  )
}

const HOLD_MS = 220
const SWIPE_CLOSE_PX = 90

/**
 * The two invisible halves of a story: a tap on the left third goes back, anywhere else forward; pressing and holding
 * pauses (onHold), and dragging down follows the finger (onDrag) and closes past a point (onSwipeDown).
 */
export function TapZones({
  onPrev,
  onNext,
  onHold,
  onDrag,
  onSwipeDown,
}: {
  onPrev: () => void
  onNext: () => void
  onHold: (held: boolean) => void
  onDrag?: (dy: number | null) => void
  onSwipeDown?: () => void
}) {
  const gesture = useRef<{ x: number; y: number; timer: number; held: boolean; dragging: boolean; dy: number } | null>(null)
  const suppress = useRef(false)

  const quiet = () => {
    suppress.current = true
    window.setTimeout(() => (suppress.current = false), 400)
  }

  const down = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const timer = window.setTimeout(() => {
      if (!gesture.current || gesture.current.dragging) return
      gesture.current.held = true
      onHold(true)
    }, HOLD_MS)
    gesture.current = { x: event.clientX, y: event.clientY, timer, held: false, dragging: false, dy: 0 }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture is a nicety.
    }
  }

  const move = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const g = gesture.current
    if (!g || !onDrag) return
    const dx = event.clientX - g.x
    const dy = event.clientY - g.y
    if (!g.dragging && dy > 12 && Math.abs(dy) > Math.abs(dx)) {
      g.dragging = true
      clearTimeout(g.timer)
      if (g.held) {
        g.held = false
        onHold(false)
      }
    }
    if (g.dragging) {
      g.dy = Math.max(0, dy)
      onDrag(g.dy)
    }
  }

  const up = () => {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    clearTimeout(g.timer)
    if (g.dragging) {
      quiet()
      if (g.dy > SWIPE_CLOSE_PX && onSwipeDown) onSwipeDown()
      else onDrag?.(null)
      return
    }
    if (g.held) {
      quiet()
      onHold(false)
    }
  }

  const cancel = () => {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    clearTimeout(g.timer)
    if (g.dragging) onDrag?.(null)
    if (g.held) onHold(false)
  }

  const handlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel, onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() }
  const click = (go: () => void) => () => {
    if (suppress.current) {
      suppress.current = false
      return
    }
    go()
  }

  return (
    <div className="rp-zones">
      <button type="button" className="rp-zone prev" aria-label="이전 장면" {...handlers} onClick={click(onPrev)} />
      <button type="button" className="rp-zone next" aria-label="다음 장면" {...handlers} onClick={click(onNext)} />
    </div>
  )
}

/** Arrow keys for stories on a computer. */
export function useArrowKeys(onPrev: () => void, onNext: () => void) {
  const live = useRef({ onPrev, onNext })
  live.current = { onPrev, onNext }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return
      if (event.key === 'ArrowRight') live.current.onNext()
      else if (event.key === 'ArrowLeft') live.current.onPrev()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
}

/** A number counting up from 0 when it appears (straight to the end with reduced motion). */
export function CountUp({ value, duration = 1300, delay = 150 }: { value: number; duration?: number; delay?: number }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  useEffect(() => {
    if (reduced) {
      setShown(value)
      return
    }
    let frame = 0
    let start = 0
    const loop = (time: number) => {
      if (!start) start = time
      const n = countUp(value, time - start - delay, duration)
      setShown(n)
      if (n !== value) frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [value, duration, delay, reduced])
  return <>{shown.toLocaleString('ko-KR')}</>
}

/**
 * Text split into letters that animate in one by one (CSS does the motion, with --i as each letter's turn). Words stay
 * whole, so a line still only breaks between words.
 */
export function Letters({ text, className, step = 45 }: { text: string; className?: string; step?: number }) {
  let i = 0
  const words = text.split(' ')
  return (
    <span className={`rp-letters ${className ?? ''}`}>
      {words.map((word, w) => (
        <span key={w}>
          <span className="rp-word">
            {Array.from(word).map((letter, k) => (
              <span key={k} className="rp-letter" style={{ '--i': i++, '--step': `${step}ms` } as CSSProperties}>
                {letter}
              </span>
            ))}
          </span>
          {w < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </span>
  )
}
