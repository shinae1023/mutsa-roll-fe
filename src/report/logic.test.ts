import { describe, expect, it } from 'vitest'
import { CREDITS, CREDIT_EXTRAS, EVENTS, STATS } from './content'
import {
  commitsLine,
  countUp,
  creditGroups,
  creditMoments,
  creditsDuration,
  endingAction,
  formatEventDate,
  isRevealed,
  MAX_TICK_MS,
  memorySlides,
  openingLines,
  photosOf,
  slideDurations,
  SLIDE_MS,
  stepStory,
  tick,
} from './logic'

describe('report dates and numbers', () => {
  it('writes event dates the Korean way', () => {
    expect(formatEventDate('2026-03-10')).toBe('2026년 3월 10일')
    expect(formatEventDate('2026-11-21')).toBe('2026년 11월 21일')
    expect(EVENTS.map((e) => formatEventDate(e.date))).toEqual([
      '2026년 3월 10일',
      '2026년 3월 13일',
      '2026년 7월 23일',
      '2026년 8월 25일',
      '2026년 8월 29일',
      '2026년 10월 31일',
      '2026년 11월 21일',
      '2026년 12월 17일',
    ])
  })

  it('writes the commits with a thousands comma, and "수백 개" without a count', () => {
    expect(commitsLine(null)).toEqual({ figure: null, text: '커밋 수백 개를 남겼어요' })
    expect(commitsLine(0).figure).toBeNull()
    expect(commitsLine(Number.NaN).figure).toBeNull()
    expect(commitsLine(1234)).toEqual({ figure: 1234, text: '커밋 1,234개를 남겼어요' })
  })

  it('opens with the year in five lines', () => {
    expect(openingLines({ meetings: 18, babyLions: 29, commits: null })).toEqual([
      '올해 우리는',
      '29명의 아기사자가 들어왔고',
      '18번 모였고',
      '커밋 수백 개를 남겼어요',
      '그 순간들을 모아봤어요',
    ])
    expect(STATS).toEqual({ meetings: 19, babyLions: 29, commits: 5727 })
    expect(openingLines(STATS)[2]).toBe('19번 모였고')
    expect(openingLines(STATS)[3]).toBe('커밋 5,727개를 남겼어요')
  })

  it('counts up from 0, quickly at first, and lands exactly on the number', () => {
    expect(countUp(29, 0, 1000)).toBe(0)
    expect(countUp(29, -50, 1000)).toBe(0)
    expect(countUp(29, 500, 1000)).toBeGreaterThan(29 / 2)
    expect(countUp(29, 999, 1000)).toBeLessThanOrEqual(29)
    expect(countUp(29, 1000, 1000)).toBe(29)
    expect(countUp(29, 5000, 1000)).toBe(29)
    const steps = [0, 100, 200, 400, 800, 1000].map((t) => countUp(18, t, 1000))
    expect([...steps].sort((a, b) => a - b)).toEqual(steps)
  })
})

describe('stories', () => {
  const durations = [1000, 2000, 500]

  it('moves on by itself once a slide has been shown long enough', () => {
    let clock = { index: 0, elapsed: 0 }
    for (let i = 0; i < 9; i++) clock = tick(clock, 100, durations)
    expect(clock).toMatchObject({ index: 0, elapsed: 900 })
    clock = tick(clock, 100, durations)
    expect(clock).toEqual({ index: 1, elapsed: 0, ended: false })
  })

  it('ends after the last slide, and stays on it', () => {
    let clock = tick({ index: 2, elapsed: 450 }, 60, durations)
    expect(clock).toEqual({ index: 2, elapsed: 500, ended: true })
    clock = tick({ index: 2, elapsed: 0 }, 10, durations)
    expect(clock.ended).toBe(false)
  })

  it('never jumps more than one frame’s worth after the phone sleeps', () => {
    const clock = tick({ index: 0, elapsed: 0 }, 60_000, durations)
    expect(clock).toEqual({ index: 0, elapsed: MAX_TICK_MS, ended: false })
    expect(tick({ index: 0, elapsed: 0 }, -5, durations).elapsed).toBe(0)
  })

  it('goes next and back by taps; back on the first starts it over, next on the last ends', () => {
    expect(stepStory(0, 1, 3)).toEqual({ index: 1, ended: false })
    expect(stepStory(1, -1, 3)).toEqual({ index: 0, ended: false })
    expect(stepStory(0, -1, 3)).toEqual({ index: 0, ended: false })
    expect(stepStory(2, 1, 3)).toEqual({ index: 2, ended: true })
  })
})

describe('memory films', () => {
  it('start with the title and end with the next memory', () => {
    for (const event of EVENTS) {
      const slides = memorySlides(event.photos.length, event.captions)
      expect(slides[0]).toEqual({ kind: 'title' })
      expect(slides.at(-1)).toEqual({ kind: 'next' })
    }
  })

  it('show the photos one by one, full screen', () => {
    const kinds = (n: number) => memorySlides(n, []).map((s) => s.kind)
    expect(kinds(3)).toEqual(['title', 'photo', 'photo', 'photo', 'next'])
    expect(kinds(5)).toEqual(['title', 'photo', 'photo', 'photo', 'photo', 'photo', 'next'])
    expect(kinds(0)).toEqual(['title', 'next'])
    expect(memorySlides(3, ['a', 'b', 'c', 'd']).flatMap((s) => (s.kind === 'photo' ? [s.photo] : []))).toEqual([0, 1, 2, 0])
  })

  it('show every photo and every caption, in order, with mixed motion and transitions', () => {
    const captions = ['a', 'b', 'c', 'd', 'e']
    const slides = memorySlides(6, captions)
    const shown = slides.flatMap((s) => photosOf(s).filter(() => s.kind !== 'title'))
    expect(new Set(shown)).toEqual(new Set([0, 1, 2, 3, 4, 5]))
    expect(slides.flatMap((s) => (s.kind === 'photo' ? [s.caption] : []))).toEqual([...captions, undefined])
    const enters = slides.flatMap((s) => (s.kind === 'photo' ? [s.enter] : []))
    expect(new Set(enters)).toEqual(new Set(['fade', 'slide', 'zoom']))
    const motions = slides.flatMap((s) => (s.kind === 'photo' ? [s.motion] : []))
    expect(new Set(motions).size).toBeGreaterThan(1)
  })

  it('times each kind of slide', () => {
    const slides = memorySlides(4, [])
    expect(slideDurations(slides)).toEqual([SLIDE_MS.title, SLIDE_MS.photo, SLIDE_MS.photo, SLIDE_MS.photo, SLIDE_MS.photo, SLIDE_MS.next])
  })

  it('list the eight events of 2026 in order, each with its own photos but 종무식, filled by everyone', () => {
    expect(EVENTS.map((e) => e.title)).toEqual(['아기사자 OT', 'MT', '애거돈', '중앙해커톤', '신촌톤', '킥오프', '신촌연합 데모데이', '종무식'])
    const closing = EVENTS.at(-1)!
    expect(closing).toMatchObject({ open: true, photos: [], date: '2026-12-17', subtitle: '멋사의 마지막을 기록해보세요' })
    for (const event of EVENTS.filter((e) => !e.open)) {
      expect(event.photos.length).toBeGreaterThanOrEqual(3)
      for (const photo of event.photos) expect(photo.startsWith(`/report/${event.slug}/`)).toBe(true)
    }
  })
})

describe('end credits', () => {
  it('rolls 대표, 운영진 and 아기사자 by part, every baby lion counted', () => {
    const groups = creditGroups(CREDITS, '김민준')
    expect(groups.map((g) => g.title)).toEqual(['대표', '운영진', '아기사자'])
    expect(groups[0].parts).toEqual([{ part: undefined, names: [{ name: '황신애', me: false }] }])
    expect(groups[1].parts.map((p) => p.part)).toEqual(['기획/디자인', '프론트엔드', '백엔드'])
    expect(groups[1].parts.flatMap((p) => p.names)).toHaveLength(9)
    const lions = groups[2].parts.flatMap((p) => p.names)
    expect(lions).toHaveLength(STATS.babyLions)
    expect(lions.filter((n) => n.me).map((n) => n.name)).toEqual(['김민준'])
  })

  it('leaves out empty parts and headings', () => {
    const groups = creditGroups([
      { title: '대표', parts: [{ names: [] }] },
      { title: '운영진', parts: [{ part: '백엔드', names: ['가'] }, { part: '프론트엔드', names: [] }] },
    ])
    expect(groups).toEqual([{ title: '운영진', parts: [{ part: '백엔드', names: [{ name: '가', me: false }] }] }])
  })

  it('rolls every memory and then 종무식, with dates', () => {
    const moments = creditMoments(EVENTS, CREDIT_EXTRAS)
    expect(moments.map((m) => m.title)).toEqual(['아기사자 OT', 'MT', '애거돈', '중앙해커톤', '신촌톤', '킥오프', '신촌연합 데모데이', '종무식'])
    expect(moments.at(-1)).toEqual({ title: '종무식', date: '2026년 12월 17일' })
    expect(moments.filter((m) => m.title === '종무식')).toHaveLength(1)
  })

  it('rolls at about 100px a second, within limits', () => {
    expect(creditsDuration(100)).toBe(10_000)
    expect(creditsDuration(2000)).toBe(20_000)
    expect(creditsDuration(50_000)).toBe(26_000)
  })

  it('leads to writing before the reveal and to my tree after it, by the server clock', () => {
    const phoneNow = Date.parse('2026-12-17T09:00:00Z')
    // The phone is 10 minutes slow: the server already passed the reveal.
    const reveal = { revealAt: '2026-12-17T09:05:00Z', now: '2026-12-17T09:10:00Z', receivedAt: phoneNow }
    expect(isRevealed(reveal, phoneNow)).toBe(true)
    expect(isRevealed({ ...reveal, now: '2026-12-17T09:00:00Z' }, phoneNow)).toBe(false)
    expect(endingAction(false)).toEqual({ label: '🎄 롤링페이퍼 쓰러 가기', hash: '#/people' })
    expect(endingAction(true)).toEqual({ label: '🎄 내 트리 보러 가기', hash: '#/tree' })
  })
})
