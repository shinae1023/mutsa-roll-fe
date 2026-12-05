import { useEffect, useRef } from 'react'
import { useReducedMotion } from './effects'

const BULBS = ['#ffd36b', '#ff5a4e', '#5fe39a', '#fff1c4', '#ff9f40']
const BOKEH = ['#f6c453', '#c0392b', '#1f9d6b', '#f7e7a1']

/** A soft round glow of one color, drawn once and then stamped (much cheaper than a gradient every frame). */
function glow(color: string, size: number, core = 0): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const r = size / 2
  const grad = g.createRadialGradient(r, r, 0, r, r, r)
  if (core > 0) grad.addColorStop(0, '#ffffff')
  grad.addColorStop(core, color)
  grad.addColorStop(1, 'transparent')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  return c
}

/** A four-pointed glint of gold, for the glitter. */
function glint(size: number): HTMLCanvasElement {
  const c = glow('#f6d98b', size, 0.12)
  const g = c.getContext('2d')!
  const r = size / 2
  g.globalCompositeOperation = 'lighter'
  g.fillStyle = '#fff6d0'
  g.beginPath()
  g.moveTo(r, 0)
  g.quadraticCurveTo(r, r, size, r)
  g.quadraticCurveTo(r, r, r, size)
  g.quadraticCurveTo(r, r, 0, r)
  g.quadraticCurveTo(r, r, r, 0)
  g.fill()
  return c
}

interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  phase: number
  speed: number
  kind: number
}

/** The top safe area (notch) in CSS pixels, which the string of lights hangs below. */
function safeTop(host: HTMLElement): number {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;visibility:hidden;height:env(safe-area-inset-top)'
  host.appendChild(probe)
  const h = probe.offsetHeight
  probe.remove()
  return h
}

/**
 * The festive air over every screen of the report, on one canvas: warm string lights twinkling along the top (when
 * `lights`), gold glitter drifting down, a few soft bokeh orbs and gentle snow. Capped particle counts, at most 2
 * device pixels per CSS pixel, 30 frames a second, nothing while the page is hidden, nothing at all with reduced
 * motion. Taps go through it.
 */
export function Ambience({ lights }: { lights: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduced = useReducedMotion()
  // Read on every frame, so that switching screens does not start the glitter over.
  const lit = useRef(lights)
  lit.current = lights

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || reduced) return
    const sprites = {
      glint: glint(24),
      bulbs: BULBS.map((c) => glow(c, 40, 0.18)),
      bokeh: BOKEH.map((c) => glow(c, 96)),
    }
    let width = 0
    let height = 0
    let top = 0
    let motes: Mote[] = []
    const mote = (kind: number, anywhere: boolean): Mote => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -20,
      vx: (Math.random() - 0.5) * (kind === 2 ? 0.25 : 0.15),
      vy: kind === 0 ? 0.25 + Math.random() * 0.35 : kind === 1 ? 0.5 + Math.random() * 0.6 : (Math.random() - 0.5) * 0.12,
      size: kind === 0 ? 7 + Math.random() * 9 : kind === 1 ? 1 + Math.random() * 1.8 : 30 + Math.random() * 70,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 2.2,
      kind,
    })

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const box = canvas.getBoundingClientRect()
      // Mounted before the dialog is shown, the canvas has no size yet: wait for the observer below.
      if (box.width < 2 || box.height < 2) return
      if (Math.abs(box.width - width) < 1 && Math.abs(box.height - height) < 1) return
      width = box.width
      height = box.height
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      top = canvas.parentElement ? safeTop(canvas.parentElement) : 0
      const area = width * height
      const glitter = Math.min(34, Math.round(area / 9000))
      const snow = Math.min(36, Math.round(area / 10000))
      motes = [
        ...Array.from({ length: glitter }, () => mote(0, true)),
        ...Array.from({ length: snow }, () => mote(1, true)),
        ...Array.from({ length: 6 }, () => mote(2, true)),
      ]
    }

    /** The bulbs along two or three sagging swags of wire. */
    const bulbsOf = () => {
      const swags = Math.max(2, Math.round(width / 190))
      const span = width / swags
      const sag = Math.min(26, span * 0.14)
      const points: { x: number; y: number; i: number }[] = []
      const step = 30
      let i = 0
      for (let s = 0; s < swags; s++) {
        const x0 = s * span
        const n = Math.max(3, Math.round(span / step))
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n
          points.push({ x: x0 + t * span, y: top + 4 + sag * 4 * t * (1 - t), i: i++ })
        }
      }
      return { swags, span, sag, points }
    }

    const draw = (time: number) => {
      if (width === 0) return
      const t = time / 1000
      ctx.clearRect(0, 0, width, height)
      for (const m of motes) {
        if (m.kind === 2) {
          ctx.globalAlpha = 0.1 + 0.06 * Math.sin(t * 0.5 + m.phase)
          const s = sprites.bokeh[Math.floor(m.phase * 10) % sprites.bokeh.length]
          ctx.drawImage(s, m.x - m.size, m.y - m.size, m.size * 2, m.size * 2)
        } else if (m.kind === 1) {
          ctx.globalAlpha = 0.55
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2)
          ctx.fill()
        } else {
          const tw = Math.max(0, Math.sin(t * m.speed + m.phase))
          ctx.globalAlpha = 0.15 + 0.85 * tw * tw * tw
          const s = m.size * (0.6 + 0.4 * tw)
          ctx.drawImage(sprites.glint, m.x - s / 2, m.y - s / 2, s, s)
        }
      }
      if (lit.current) {
        const { swags, span, sag, points } = bulbsOf()
        ctx.globalAlpha = 0.9
        ctx.strokeStyle = '#1c3a2b'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        for (let s = 0; s < swags; s++) {
          ctx.moveTo(s * span, top + 4)
          ctx.quadraticCurveTo(s * span + span / 2, top + 4 + sag * 2, (s + 1) * span, top + 4)
        }
        ctx.stroke()
        for (const p of points) {
          // Neighbours twinkle out of step, like a real string.
          const on = 0.55 + 0.45 * Math.sin(t * 2.1 + p.i * 1.7)
          const sprite = sprites.bulbs[p.i % sprites.bulbs.length]
          ctx.globalAlpha = 0.35 + 0.65 * on
          ctx.drawImage(sprite, p.x - 16, p.y - 6, 32, 32)
          ctx.globalAlpha = 0.75 + 0.25 * on
          ctx.fillStyle = BULBS[p.i % BULBS.length]
          ctx.beginPath()
          ctx.ellipse(p.x, p.y + 10, 3, 4.5, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#2b3a30'
          ctx.fillRect(p.x - 2, p.y + 3, 4, 3)
        }
      }
      ctx.globalAlpha = 1
    }

    const step = (dt: number) => {
      for (const m of motes) {
        m.phase += 0.01 * dt
        m.x += (m.vx + (m.kind === 2 ? 0 : Math.sin(m.phase * 3) * 0.15)) * dt
        m.y += m.vy * dt
        if (m.y > height + 30 || (m.kind === 2 && m.y < -100)) Object.assign(m, mote(m.kind, m.kind === 2), m.kind === 2 ? {} : { y: -20 })
        if (m.x < -100) m.x = width + 20
        if (m.x > width + 100) m.x = -20
      }
    }

    let frame = 0
    let last = 0
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop)
      if (time - last < 33) return
      const dt = last === 0 ? 1 : Math.min((time - last) / 16.7, 4)
      last = time
      step(dt)
      draw(time)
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
    resize()
    start()
    // The canvas gets its size when the dialog opens, and a new one when the phone turns.
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
    sized?.observe(canvas)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stop()
      sized?.disconnect()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [reduced])

  if (reduced) return null
  return <canvas ref={ref} className="rp-ambience" aria-hidden="true" data-testid="report-ambience" />
}
