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

const GOLDS = ['#f6c453', '#f7e7a1', '#e8b64c', '#fff6d0']
const FIREWORK_COLORS = ['#f6c453', '#f7e7a1', '#ff4d4d', '#c0392b', '#ffffff', '#ffd9a0']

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
  /** 0: a glint of glitter, 1: a shard of paper (shatter); 0: a spark, 1: a rocket going up (fireworks). */
  kind: number
}

interface System {
  /** Moves everything dt frames (1 = 1/60 s) on; false once there is nothing left to draw. */
  step(dt: number, width: number, height: number): boolean
  draw(ctx: CanvasRenderingContext2D): void
}

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

/**
 * The letter bursting: gold glitter and shards of cream paper flying out from the middle of the screen towards the
 * edges, slowing down and fading in about a second and a half.
 */
function shatter(width: number, height: number): System {
  const count = Math.min(190, Math.round((width * height) / 1800))
  const reach = Math.hypot(width, height) / 2
  const parts: Particle[] = Array.from({ length: count }, (_, i) => {
    const angle = Math.random() * Math.PI * 2
    const shard = i % 4 === 0
    const speed = (reach / 26) * (0.45 + Math.random() * 0.75)
    return {
      x: width / 2 + Math.cos(angle) * 10,
      y: height * 0.45 + Math.sin(angle) * 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      max: 60 + Math.random() * 45,
      color: shard ? pick(['#fff8ea', '#f5e6c8', '#f7e7a1']) : pick(GOLDS),
      size: shard ? 7 + Math.random() * 10 : 1.5 + Math.random() * 2.5,
      spin: (Math.random() - 0.5) * 0.5,
      angle: Math.random() * Math.PI,
      kind: shard ? 1 : 0,
    }
  })
  return {
    step(dt) {
      let alive = false
      for (const p of parts) {
        p.life += dt
        const drag = Math.pow(0.93, dt)
        p.vx *= drag
        p.vy = p.vy * drag + 0.04 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.angle += p.spin * dt
        if (p.life < p.max) alive = true
      }
      return alive
    },
    draw(ctx) {
      for (const p of parts) {
        if (p.life >= p.max) continue
        const fade = Math.max(0, 1 - p.life / p.max)
        if (p.kind === 1) {
          ctx.globalAlpha = fade
          ctx.fillStyle = p.color
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.angle)
          ctx.beginPath()
          ctx.moveTo(-p.size / 2, -p.size / 3)
          ctx.lineTo(p.size / 2, -p.size / 5)
          ctx.lineTo(p.size / 3, p.size / 3)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        } else {
          // Glitter catches the light now and then.
          ctx.globalAlpha = fade * (0.55 + 0.45 * Math.sin(p.life * 0.6 + p.angle * 5))
          ctx.fillStyle = p.color
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
        }
      }
      ctx.globalAlpha = 1
    },
  }
}

const MAX_SPARKS = 700

/** Points of a heart or a five-pointed star, as unit directions with their own speeds. */
function shapeOf(kind: 'round' | 'heart' | 'star', n: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2
    if (kind === 'heart') {
      const x = 16 * Math.pow(Math.sin(t), 3)
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
      return { x: x / 17, y: y / 17 }
    }
    if (kind === 'star') {
      const r = 0.55 + 0.45 * Math.pow(Math.abs(Math.cos((t * 5) / 2)), 3)
      return { x: Math.cos(t - Math.PI / 2) * r, y: Math.sin(t - Math.PI / 2) * r }
    }
    return { x: Math.cos(t), y: Math.sin(t) }
  })
}

/**
 * Fireworks in gold, red and white: rockets go up and burst, now and then into a heart or a star, with a grand volley
 * at the start; for as long as the canvas is shown, never more than a fixed number of sparks.
 */
function fireworks(): System {
  const sparks: Particle[] = []
  let wait = 4
  let launched = 0
  const burst = (x: number, y: number) => {
    const shape = launched > 3 && Math.random() < 0.28 ? pick(['heart', 'star'] as const) : 'round'
    const color = pick(FIREWORK_COLORS)
    const second = Math.random() < 0.5 ? pick(FIREWORK_COLORS) : color
    const n = shape === 'round' ? 70 + Math.floor(Math.random() * 40) : 90
    const power = 3.4 + Math.random() * 1.8
    for (const [i, d] of shapeOf(shape, n).entries()) {
      const jitter = shape === 'round' ? 0.75 + Math.random() * 0.35 : 1
      sparks.push({
        x,
        y,
        vx: d.x * power * jitter,
        vy: d.y * power * jitter,
        life: 0,
        max: 60 + Math.random() * 35,
        color: i % 3 === 0 ? second : color,
        size: 1.6 + Math.random() * 1.6,
        spin: 0,
        angle: 0,
        kind: 0,
      })
    }
  }
  return {
    step(dt, width, height) {
      wait -= dt
      if (wait <= 0 && sparks.length < MAX_SPARKS - 110) {
        launched++
        // A quick volley first, then one every half second or so.
        wait = launched < 6 ? 12 + Math.random() * 10 : 24 + Math.random() * 26
        const x = width * (0.12 + Math.random() * 0.76)
        const target = height * (0.1 + Math.random() * 0.32)
        sparks.push({ x, y: height + 10, vx: (Math.random() - 0.5) * 0.8, vy: -Math.sqrt(2 * 0.12 * (height + 10 - target)), life: 0, max: 200, color: '#fff3c4', size: 2.4, spin: 0, angle: target, kind: 1 })
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]
        p.life += dt
        if (p.kind === 1) {
          p.vy += 0.12 * dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          if (p.vy >= -0.5 || p.y <= p.angle) {
            sparks.splice(i, 1)
            burst(p.x, p.y)
          }
          continue
        }
        p.vx *= Math.pow(0.955, dt)
        p.vy = p.vy * Math.pow(0.955, dt) + 0.045 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        if (p.life >= p.max) sparks.splice(i, 1)
      }
      return true
    },
    draw(ctx) {
      ctx.globalCompositeOperation = 'lighter'
      for (const p of sparks) {
        const fade = p.kind === 1 ? 1 : Math.max(0, 1 - p.life / p.max)
        // Sparks flicker as they die out.
        ctx.globalAlpha = fade > 0.4 ? fade : fade * (0.5 + 0.5 * Math.sin(p.life * 1.3))
        ctx.strokeStyle = p.color
        ctx.lineWidth = p.size
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - p.vx * (p.kind === 1 ? 4 : 2.4), p.y - p.vy * (p.kind === 1 ? 4 : 2.4))
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/**
 * The letter shattering, or fireworks, on a canvas the size of its box: at most 2 device pixels per CSS pixel, a capped number of
 * particles, and nothing drawn while the page is hidden. Taps go through it. Not shown at all with reduced motion.
 */
export function Particles({ kind, className }: { kind: 'shatter' | 'fireworks'; className?: string }) {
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
    const system = kind === 'shatter' ? shatter(width, height) : fireworks()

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
