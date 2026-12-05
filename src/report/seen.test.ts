import { describe, expect, it } from 'vitest'
import { load, remove } from '../storage'
import { hasSeenReport, markReportSeen, reportSeenKey } from './seen'

describe('report seen flag', () => {
  it('is kept per member, under rp:report-seen:<id>', () => {
    remove(reportSeenKey(41))
    remove(reportSeenKey(42))
    expect(reportSeenKey(41)).toBe('rp:report-seen:41')
    expect(hasSeenReport(41)).toBe(false)
    markReportSeen(41)
    expect(hasSeenReport(41)).toBe(true)
    expect(load(reportSeenKey(41))).toBe(true)
    // Another member on the same phone still gets the envelope.
    expect(hasSeenReport(42)).toBe(false)
  })
})
