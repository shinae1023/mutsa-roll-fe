// The report's own festive type, self-hosted and loaded only with the report chunk (the app keeps its own font).
// Hahmlet comes in ~90 small unicode-range pieces: the browser fetches only the pieces holding the letters shown.
import '@fontsource/hahmlet/800.css'
import '@fontsource/playfair-display/latin-900-italic.css'
import '@fontsource/cinzel/latin-700.css'
import { useEffect, useState } from 'react'
import { CLUB_NAME, CREDITS, CREDIT_EXTRAS, EVENTS, REPORT_YEAR, STATS } from './content'
import { openingLines } from './logic'

/** Korean titles: an elegant high-contrast serif. */
const DISPLAY = '800 1em Hahmlet'
/** Numbers and the year: a black italic display serif. */
const NUMERALS = 'italic 900 1em "Playfair Display"'
/** Small labels: classic capitals. */
const LABEL = '700 1em Cinzel'

/** What the first screen shows in the new type: waited for (briefly), so that nothing swaps fonts while it moves in. */
const FIRST = `${REPORT_YEAR} 멋사 연말 보고서가 도착했어요`
/** Everything else set in it, fetched in the background while the envelope is on screen. */
const LATER = [
  CLUB_NAME,
  ...openingLines(STATS),
  '올해 우리는 그 순간들을 모아봤어요 번 모였고 명의 아기사자가 들어왔고 커밋 개를 남겼어요',
  '추억 다음 추억 함께한 사람들 모든 추억을 다 봤어요 멋사의 마지막을 기록해보세요',
  ...EVENTS.map((e) => e.title),
  ...CREDIT_EXTRAS.map((e) => e.title),
  ...CREDITS.flatMap((c) => c.parts.flatMap((p) => [p.part ?? '', ...p.names])),
  '대표 운영진 아기사자 함께한 순간들 1년 동안 고마웠어요 항상 응원합니다',
].join(' ')

function load(font: string, text: string): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts?.load) return Promise.resolve()
  return document.fonts.load(font, text).catch(() => {})
}

/**
 * True once the report's fonts for its first screen are in, or after `timeout` ms at the latest (a slow network then
 * gets the fallback first; font-display: swap). Starts fetching the rest at once.
 */
export function useReportFonts(timeout = 700): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let done = false
    const finish = () => {
      if (!done) setReady((done = true))
    }
    const timer = window.setTimeout(finish, timeout)
    Promise.all([load(DISPLAY, FIRST), load(NUMERALS, `${REPORT_YEAR} 0123456789,`), load(LABEL, `${REPORT_YEAR} ·`)]).then(finish)
    void load(DISPLAY, LATER)
    return () => {
      done = true
      clearTimeout(timer)
    }
  }, [timeout])
  return ready
}
