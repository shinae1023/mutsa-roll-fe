import { useEffect, useRef } from 'react'

interface Flake {
  x: number
  y: number
  r: number
  speed: number
  drift: number
  phase: number
}

/**
 * Snow falling over the whole screen while the tree waits. One small canvas, about one flake per 9000 px² (some 60 on
 * a phone), drawn at most 30 times a second and not at all while the page is hidden. Taps go through it. With reduced
 * motion the flakes stay where they are.
 */
export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let flakes: Flake[] = []

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.min(120, Math.round((width * height) / 9000))
      flakes = Array.from({ length: count }, (_, i) => flakes[i] ?? newFlake(width, height, true))
      draw()
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      for (const f of flakes) {
        ctx.globalAlpha = 0.35 + f.r / 6
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    let frame = 0
    let last = 0
    const step = (time: number) => {
      frame = requestAnimationFrame(step)
      if (time - last < 33) return
      const dt = last === 0 ? 1 : Math.min((time - last) / 16.7, 4)
      last = time
      for (const f of flakes) {
        f.phase += 0.02 * dt
        f.y += f.speed * dt
        f.x += (Math.sin(f.phase) * 0.4 + f.drift) * dt
        if (f.y > height + 4) Object.assign(f, newFlake(width, height, false))
        if (f.x < -4) f.x = width + 4
        if (f.x > width + 4) f.x = -4
      }
      draw()
    }
    const start = () => {
      if (still || frame || document.visibilityState !== 'visible') return
      last = 0
      frame = requestAnimationFrame(step)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const visibility = () => (document.visibilityState === 'visible' ? start() : stop())

    resize()
    start()
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stop()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  return <canvas ref={ref} className="snowfall" aria-hidden="true" data-testid="snowfall" />
}

function newFlake(width: number, height: number, anywhere: boolean): Flake {
  const r = 0.8 + Math.random() * 2.2
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -4,
    r,
    // Bigger flakes are nearer, so they fall faster.
    speed: 0.35 + r * 0.25,
    drift: (Math.random() - 0.5) * 0.3,
    phase: Math.random() * Math.PI * 2,
  }
}
