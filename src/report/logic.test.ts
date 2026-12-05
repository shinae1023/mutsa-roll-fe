import { describe, expect, it } from 'vitest'
import { CREDIT_EXTRAS, EVENTS, STATS } from './content'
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
import type { Member } from '../types'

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
      '2026년 11월 21일',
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

  it('put two or three photos in a collage from four photos on', () => {
    const kinds = (n: number) => memorySlides(n, []).map((s) => (s.kind === 'collage' ? `c${s.photos.length}` : s.kind))
    expect(kinds(3)).toEqual(['title', 'photo', 'photo', 'photo', 'next'])
    expect(kinds(4)).toEqual(['title', 'photo', 'c2', 'photo', 'next'])
    expect(kinds(5)).toEqual(['title', 'photo', 'photo', 'c2', 'photo', 'next'])
    expect(kinds(6)).toEqual(['title', 'photo', 'photo', 'c3', 'photo', 'next'])
    expect(kinds(0)).toEqual(['title', 'next'])
  })

  it('show every photo and every caption, in order, with mixed motion and transitions', () => {
    const captions = ['a', 'b', 'c', 'd', 'e']
    const slides = memorySlides(6, captions)
    const shown = slides.flatMap((s) => photosOf(s).filter(() => s.kind !== 'title'))
    expect(new Set(shown)).toEqual(new Set([0, 1, 2, 3, 4, 5]))
    expect(slides.flatMap((s) => (s.kind === 'photo' || s.kind === 'collage' ? [s.caption] : []))).toEqual(captions)
    const enters = slides.flatMap((s) => (s.kind === 'photo' || s.kind === 'collage' ? [s.enter] : []))
    expect(new Set(enters)).toEqual(new Set(['fade', 'slide', 'zoom']))
    const motions = slides.flatMap((s) => (s.kind === 'photo' ? [s.motion] : []))
    expect(new Set(motions).size).toBeGreaterThan(1)
  })

  it('times each kind of slide', () => {
    const slides = memorySlides(4, [])
    expect(slideDurations(slides)).toEqual([SLIDE_MS.title, SLIDE_MS.photo, SLIDE_MS.collage, SLIDE_MS.photo, SLIDE_MS.next])
  })

  it('list the six events of 2026 in order, each with photos and captions', () => {
    expect(EVENTS.map((e) => e.title)).toEqual(['아기사자 OT', 'MT', '애거돈', '중앙해커톤', '신촌톤', '신촌연합 데모데이'])
    for (const event of EVENTS) {
      expect(event.photos.length).toBeGreaterThanOrEqual(4)
      expect(event.captions.length).toBeGreaterThanOrEqual(3)
      for (const photo of event.photos) expect(photo.startsWith(`/report/${event.slug}/`)).toBe(true)
    }
  })
})

describe('end credits', () => {
  const m = (id: number, name: string, part: Member['part'], staff = false, president = false): Member => ({ id, name, part, staff, president })
  const recipients = [
    m(1, '홍대표', 'BACKEND', true, true),
    m(2, '김기획', 'PLANNING_DESIGN', true),
    m(3, '이디자', 'PLANNING_DESIGN'),
    m(4, '박프론', 'FRONTEND', true),
    m(6, '최백엔', 'BACKEND', true),
    m(7, '김민준', 'BACKEND'),
    m(9, '테스트', 'FRONTEND'),
  ]
  const me = m(5, '김민준', 'FRONTEND')

  it('rolls 대표, 운영진 and 아기사자, me among them, without the test account', () => {
    const groups = creditGroups(recipients, me)
    expect(groups.map((g) => g.title)).toEqual(['대표', '운영진', '아기사자'])
    expect(groups[0].names.map((n) => n.name)).toEqual(['홍대표'])
    expect(groups[1].names.map((n) => n.name)).toEqual(['김기획', '박프론', '최백엔'])
    expect(groups[2].names.map((n) => n.id)).toEqual([3, 5, 7])
    expect(groups[2].names.find((n) => n.id === 5)?.me).toBe(true)
    expect(groups.flatMap((g) => g.names).some((n) => n.name === '테스트')).toBe(false)
  })

  it('lists the president once, even when the president watches', () => {
    const president = recipients[0]
    const groups = creditGroups(recipients.slice(1), president)
    expect(groups[0]).toEqual({ title: '대표', names: [{ id: 1, name: '홍대표', me: true }] })
    expect(groups.flatMap((g) => g.names).filter((n) => n.id === 1)).toHaveLength(1)
  })

  it('leaves out empty groups', () => {
    expect(creditGroups([], me).map((g) => g.title)).toEqual(['아기사자'])
    expect(creditGroups([])).toEqual([])
  })

  it('rolls every memory and then 종무식, with dates', () => {
    const moments = creditMoments(EVENTS, CREDIT_EXTRAS)
    expect(moments.map((m) => m.title)).toEqual(['아기사자 OT', 'MT', '애거돈', '중앙해커톤', '신촌톤', '신촌연합 데모데이', '종무식'])
    expect(moments.at(-1)).toEqual({ title: '종무식', date: '2026년 12월 17일' })
    // Only in the credits: no memory card for it.
    expect(EVENTS.some((e) => e.title === '종무식')).toBe(false)
  })

  it('takes about a second a line, within limits', () => {
    expect(creditsDuration(1)).toBe(14_000)
    expect(creditsDuration(30)).toBe(27_000)
    expect(creditsDuration(500)).toBe(42_000)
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
