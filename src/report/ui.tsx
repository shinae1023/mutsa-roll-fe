import type { CSSProperties } from 'react'
import { REPORT_YEAR, type ReportEvent } from './content'
import './report.css'

/** The report's name, as its dialog is called. */
export const REPORT_LABEL = `${REPORT_YEAR} 멋사 연말 보고서`

/** CSS custom properties in a style prop. */
export const vars = (v: Record<string, string | number>) => v as CSSProperties
/** An event's two colors, for the gradients of its card and slides. */
export const colorsOf = (event: ReportEvent) => vars({ '--c1': event.colors[0], '--c2': event.colors[1] })

export function CloseButton({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" className={`rp-close ${className ?? ''}`} aria-label={label} onClick={onClick}>
      <span aria-hidden="true">✕</span>
    </button>
  )
}

/** A ring of sparkles bursting out of the middle of its parent, after delay ms (see .rp-burst). */
export function Burst({ delay = 0, reach = 90, rays = 12, className }: { delay?: number; reach?: number; rays?: number; className?: string }) {
  return (
    <span className={`rp-burst ${className ?? ''}`} style={vars({ '--burst-delay': `${delay}ms`, '--reach': `${reach}px` })} aria-hidden="true">
      <span className="rp-burst-ring" />
      {Array.from({ length: rays }, (_, i) => (
        <span key={i} className="rp-burst-ray" style={vars({ '--a': `${(i / rays) * 360 + (i % 2) * 8}deg` })} />
      ))}
    </span>
  )
}
