import { useEffect, useRef, useState } from 'react'

/** Whether the phone asks for less motion; follows the setting while the page is open. */
export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const list = matchMedia(query)
    const update = () => setReduced(list.matches)
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [])
  return reduced
}

const COLORS = ['#f6c453', '#c0392b', '#ffffff', '#7fd1c7', '#f6a6c1', '#6c8cff']

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
  spin: number
  angle: number
}

interface System {
  /** Moves everything dt frames (1 = 1/60 s) on; false once there is nothing left to draw. */
  step(dt: number, width: number, height: number): boolean
  draw(ctx: CanvasRenderingContext2D): void
}

/** One burst of paper confetti from the middle of the screen, falling away in about three seconds. */
function confetti(width: number, height: number): System {
  const count = Math.min(160, Math.round((width * height) / 2500))
  const parts: Particle[] = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1
    const speed = 7 + Math.random() * 9
    return {
      x: width / 2,
      y: height * 0.55,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      max: 150 + Math.random() * 60,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size: 5 + Math.random() * 6,
      spin: (Math.random() - 0.5) * 0.4,
      angle: Math.random() * Math.PI,
    }
  })
  return {
    step(dt, _w, h) {
      let alive = false
      for (const p of parts) {
        p.life += dt
        p.vx *= Math.pow(0.97, dt)
        p.vy = p.vy * Math.pow(0.97, dt) + 0.32 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.angle += p.spin * dt
        if (p.life < p.max && p.y < h + 20) alive = true
      }
      return alive
    },
    draw(ctx) {
      for (const p of parts) {
        if (p.life >= p.max) continue
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.max)
        ctx.fillStyle = p.color
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        ctx.restore()
      }
      ctx.globalAlpha = 1
    },
  }
}

const MAX_SPARKS = 420

/** Fireworks going up one after another, for as long as the canvas is shown. */
function fireworks(): System {
  const sparks: Particle[] = []
  let wait = 10
  return {
    step(dt, width, height) {
      wait -= dt
      if (wait <= 0 && sparks.length < MAX_SPARKS - 70) {
        wait = 40 + Math.random() * 45
        const x = width * (0.15 + Math.random() * 0.7)
        const y = height * (0.12 + Math.random() * 0.35)
        const color = COLORS[Math.floor(Math.random() * COLORS.length)]
        const n = 46 + Math.floor(Math.random() * 20)
        for (let i = 0; i < n; i++) {
          const angle = (i / n) * Math.PI * 2
          const speed = 2.2 + Math.random() * 2.4
          sparks.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            max: 55 + Math.random() * 35,
            color,
            size: 1.6 + Math.random() * 1.4,
            spin: 0,
            angle: 0,
          })
        }
      }
      for (const p of sparks) {
        p.life += dt
        p.vx *= Math.pow(0.96, dt)
        p.vy = p.vy * Math.pow(0.96, dt) + 0.05 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
      }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life >= sparks[i].max) sparks.splice(i, 1)
      return true
    },
    draw(ctx) {
      ctx.globalCompositeOperation = 'lighter'
      for (const p of sparks) {
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.max)
        ctx.strokeStyle = p.color
        ctx.lineWidth = p.size
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/**
 * Confetti or fireworks on a canvas the size of its box: at most 2 device pixels per CSS pixel, a capped number of
 * particles, and nothing drawn while the page is hidden. Taps go through it. Not shown at all with reduced motion.
 */
export function Particles({ kind, className }: { kind: 'confetti' | 'fireworks'; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || reduced) return
    let width = 0
    let height = 0
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const box = canvas.getBoundingClientRect()
      width = Math.max(1, box.width)
      height = Math.max(1, box.height)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    resize()
    const system = kind === 'confetti' ? confetti(width, height) : fireworks()

    let frame = 0
    let last = 0
    const loop = (time: number) => {
      const dt = last === 0 ? 1 : Math.min((time - last) / 16.7, 3)
      last = time
      const alive = system.step(dt, width, height)
      ctx.clearRect(0, 0, width, height)
      system.draw(ctx)
      frame = alive ? requestAnimationFrame(loop) : 0
    }
    const start = () => {
      if (frame || document.visibilityState !== 'visible') return
      last = 0
      frame = requestAnimationFrame(loop)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const visibility = () => (document.visibilityState === 'visible' ? start() : stop())
    start()
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stop()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [kind, reduced])

  if (reduced) return null
  return <canvas ref={ref} className={`rp-particles ${className ?? ''}`} aria-hidden="true" />
}

/** Starts loading pictures ahead, so the next slide does not wait for them. */
const preloaded = new Set<string>()
export function preload(urls: string[]): void {
  for (const url of urls) {
    if (!url || preloaded.has(url)) continue
    preloaded.add(url)
    const image = new Image()
    image.decoding = 'async'
    image.src = url
  }
}

/** Short buzz where phones allow it (and only after the user has touched the page, as browsers want). */
export function buzz(pattern: number[]): void {
  try {
    const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }
    if (typeof nav.vibrate !== 'function') return
    if (nav.userActivation && !nav.userActivation.hasBeenActive) return
    nav.vibrate(pattern)
  } catch {
    // Not supported: nothing to feel.
  }
}

/**
 * A background track for later (content.SOUNDTRACK): plays while `playing`, quietly stops otherwise. With no track
 * (null), does nothing.
 */
export function useSoundtrack(src: string | null, playing: boolean): void {
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    if (!src) return
    const track = new Audio(src)
    track.loop = true
    track.volume = 0.6
    audio.current = track
    return () => {
      track.pause()
      audio.current = null
    }
  }, [src])
  useEffect(() => {
    const track = audio.current
    if (!track) return
    if (playing) void track.play().catch(() => {})
    else track.pause()
  }, [playing, src])
}
