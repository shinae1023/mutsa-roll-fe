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
