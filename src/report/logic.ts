
/** "2026년 3월 10일" from '2026-03-10' (a calendar date, so no time zone gets in the way). */
export function formatEventDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return date
  return `${Number(m[1])}년 ${Number(m[2])}월 ${Number(m[3])}일`
}

/** The commits line of the opening; until the real count is known (null), a graceful "수백 개". */
export function commitsLine(commits: number | null): { figure: number | null; text: string } {
  if (commits === null || !Number.isFinite(commits) || commits <= 0) return { figure: null, text: '커밋 수백 개를 남겼어요' }
  const n = Math.round(commits)
  return { figure: n, text: `커밋 ${n.toLocaleString('ko-KR')}개를 남겼어요` }
}

/** What each opening slide says, in full (also read out to screen readers). */
export function openingLines(stats: { meetings: number; babyLions: number; commits: number | null }): string[] {
  return [
    '올해 우리는',
    `${stats.babyLions}명의 아기사자가 들어왔고`,
    `${stats.meetings}번 모였고`,
    commitsLine(stats.commits).text,
    '그 순간들을 모아봤어요',
  ]
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

/** A number counting up from 0 to target over duration ms, fast at first and settling at the end. */
export function countUp(target: number, elapsed: number, duration: number): number {
  if (duration <= 0 || elapsed >= duration) return target
  const t = Math.max(0, elapsed) / duration
  return Math.round(target * easeOutCubic(t))
}

// ---------------------------------------------------------------------------------------------------------------------
// Stories: slides that advance by themselves, with progress bars, tap next/prev and pause.

/** Where a story is: which slide, and how long it has been shown (paused time does not count). */
export interface StoryClock {
  index: number
  elapsed: number
}

/** One frame never moves a story by more than this, so a phone waking from sleep does not skip slides. */
export const MAX_TICK_MS = 100

/** The clock dt ms later: past the slide's duration it moves to the next slide (from 0), or ends after the last. */
export function tick(clock: StoryClock, dt: number, durations: number[]): StoryClock & { ended: boolean } {
  const elapsed = clock.elapsed + Math.min(Math.max(0, dt), MAX_TICK_MS)
  const duration = durations[clock.index] ?? 0
  if (elapsed < duration) return { index: clock.index, elapsed, ended: false }
  if (clock.index + 1 >= durations.length) return { index: clock.index, elapsed: duration, ended: true }
  return { index: clock.index + 1, elapsed: 0, ended: false }
}

/** A tap: forward past the last slide ends the story; back from the first starts it over. */
export function stepStory(index: number, delta: 1 | -1, count: number): { index: number; ended: boolean } {
  const next = index + delta
  if (next >= count) return { index: Math.max(0, count - 1), ended: true }
  return { index: Math.max(0, next), ended: false }
}

export const OPENING_MS = 2600

// ---------------------------------------------------------------------------------------------------------------------
// One memory as a little film.

export type Transition = 'fade' | 'slide' | 'zoom'
const TRANSITIONS: Transition[] = ['fade', 'slide', 'zoom']

export type MemorySlide =
  | { kind: 'title' }
  | { kind: 'photo'; photo: number; caption?: string; motion: number; enter: Transition }
  | { kind: 'next' }

export const SLIDE_MS: Record<MemorySlide['kind'], number> = { title: 3000, photo: 3600, next: 5000 }

/** Ken Burns moves: zoom in, zoom out, pan left to right, pan up diagonally. */
export const MOTIONS = 4

/**
 * The film of one memory: its title, then the photos one by one, full screen, each with the caption of the same
 * number (an empty caption shows none), and the "next memory" card at the end.
 */
export function memorySlides(photoCount: number, captions: string[]): MemorySlide[] {
  const n = Math.max(0, photoCount)
  // Every caption is shown: more captions than photos get photos again, in order.
  const count = n > 0 ? Math.max(n, captions.length) : 0
  const slides: MemorySlide[] = [{ kind: 'title' }]
  for (let k = 0; k < count; k++) {
    slides.push({ kind: 'photo', photo: k % n, caption: captions[k], motion: k % MOTIONS, enter: TRANSITIONS[k % TRANSITIONS.length] })
  }
  slides.push({ kind: 'next' })
  return slides
}

export function slideDurations(slides: MemorySlide[]): number[] {
  return slides.map((slide) => SLIDE_MS[slide.kind])
}

/** The photos a slide shows, to load the next ones ahead. */
export function photosOf(slide: MemorySlide | undefined): number[] {
  if (!slide) return []
  if (slide.kind === 'photo') return [slide.photo]
  if (slide.kind === 'title') return [0]
  return []
}

// ---------------------------------------------------------------------------------------------------------------------
// The end credits.

/** A heading of the credits (대표, 운영진, 아기사자) and its names, by part. */
export interface CreditSection {
  title: string
  parts: { part?: string; names: string[] }[]
}

export interface CreditGroup {
  title: string
  parts: { part?: string; names: { name: string; me: boolean }[] }[]
}

/** The credits as written in content.ts, my own name marked; empty parts and headings left out. */
export function creditGroups(sections: CreditSection[], myName?: string): CreditGroup[] {
  return sections
    .map(({ title, parts }) => ({
      title,
      parts: parts.filter((p) => p.names.length > 0).map(({ part, names }) => ({ part, names: names.map((name) => ({ name, me: name === myName })) })),
    }))
    .filter((group) => group.parts.length > 0)
}

/** The moments rolled in the credits: every memory, then the credits-only extras, each with its date. */
export function creditMoments(events: { title: string; date: string }[], extras: { title: string; date: string }[]): { title: string; date: string }[] {
  return [...events, ...extras].map(({ title, date }) => ({ title, date: formatEventDate(date) }))
}

/** Whether the trees are open, by the server's clock (as GET /api/reveal tells it, see api.getReveal). */
export function isRevealed(reveal: { revealAt: string; now: string; receivedAt: number }, phoneNow: number): boolean {
  const serverNow = phoneNow + (Date.parse(reveal.now) - reveal.receivedAt)
  return Date.parse(reveal.revealAt) <= serverNow
}

/** Where the last button of the report leads: to writing before the reveal, to one's own tree after it. */
export function endingAction(revealed: boolean): { label: string; hash: string } {
  return revealed ? { label: '🎄 내 트리 보러 가기', hash: '#/tree' } : { label: '🎄 롤링페이퍼 쓰러 가기', hash: '#/people' }
}

/** How long the credits take to roll `distance` pixels: about 100px a second, never too short or too long. */
export function creditsDuration(distance: number): number {
  return Math.round(Math.min(26_000, Math.max(10_000, (distance / 100) * 1000)))
}
