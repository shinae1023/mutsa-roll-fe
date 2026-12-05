import { load, save } from '../storage'

/**
 * Whether this member has already met the year-end report on this phone (opened it or put it off). Kept apart from
 * the report itself, which is loaded only when shown, so the app can decide without loading it.
 */
export const REPORT_HASH = '#/report'

export function reportSeenKey(memberId: number): string {
  return `rp:report-seen:${memberId}`
}

export function hasSeenReport(memberId: number): boolean {
  return load<boolean>(reportSeenKey(memberId)) === true
}

export function markReportSeen(memberId: number): void {
  save(reportSeenKey(memberId), true)
}
