import { beforeEach, describe, expect, it } from 'vitest'
import { IMAGE, imageFileName, layoutPages, MAX_PAGE_PX, pieceHeight, SCALE, wrapText } from './letterImage'
import { loadRead, markRead, nextUnread, readKey, saveRead, unreadCount } from './readState'
import { formatRevealDay, publicLetterHint } from './reveal'
import {
  cardDelays,
  DROP_MS,
  LIGHTS_MS,
  MAX_STEP_MS,
  rememberRevealShow,
  seenRevealShow,
  shouldPlayRevealShow,
  SHOW_MS,
} from './revealShow'
import { removeByPrefix, save } from './storage'
import { graphemeCount } from './text'

beforeEach(() => removeByPrefix('rp:'))

describe('read and unread cards', () => {
  it('keeps the read cards apart per member and per tree', () => {
    expect(readKey(3, 'personal')).not.toBe(readKey(3, 'public'))
    expect(readKey(3, 'personal')).not.toBe(readKey(4, 'personal'))
    saveRead(3, 'personal', new Set(['a', 'b']))
    expect([...loadRead(3, 'personal')]).toEqual(['a', 'b'])
    expect(loadRead(3, 'public').size).toBe(0)
    expect(loadRead(4, 'personal').size).toBe(0)
  })

  it('reads the cards opened before read/unread was shown', () => {
    save('rp:opened:7', ['x'])
    save('rp:opened-public:7', ['LETTER:1'])
    expect(loadRead(7, 'personal').has('x')).toBe(true)
    expect(loadRead(7, 'public').has('LETTER:1')).toBe(true)
  })

  it('ignores whatever else is stored under the key', () => {
    save(readKey(1, 'personal'), { not: 'a list' })
    expect(loadRead(1, 'personal').size).toBe(0)
    save(readKey(1, 'personal'), ['a', 2, null])
    expect([...loadRead(1, 'personal')]).toEqual(['a'])
  })

  it('marks a card read once', () => {
    const read = new Set(['a'])
    expect(markRead(read, 'a')).toBe(read)
    const next = markRead(read, 'b')
    expect([...next]).toEqual(['a', 'b'])
    expect([...read]).toEqual(['a'])
  })

  it('counts only cards still on the tree', () => {
    expect(unreadCount(['a', 'b', 'c'], new Set(['b', 'gone']))).toBe(2)
    expect(unreadCount([], new Set(['a']))).toBe(0)
  })

  it('finds the next unread card, from the top or after the one just read, round to the start', () => {
    const ids = ['a', 'b', 'c', 'd']
    expect(nextUnread(ids, new Set())).toBe(0)
    expect(nextUnread(ids, new Set(['a', 'b']))).toBe(2)
    expect(nextUnread(ids, new Set(['b']), 2)).toBe(3)
    expect(nextUnread(ids, new Set(['c', 'd']), 2)).toBe(0)
    expect(nextUnread(ids, new Set(ids))).toBeNull()
    expect(nextUnread([], new Set())).toBeNull()
  })
})

describe('the reveal show', () => {
  it('plays when the tree opened while watching, or the first time on this phone', () => {
    expect(shouldPlayRevealShow({ sawLocked: true, seenBefore: true })).toBe(true)
    expect(shouldPlayRevealShow({ sawLocked: true, seenBefore: false })).toBe(true)
    expect(shouldPlayRevealShow({ sawLocked: false, seenBefore: false })).toBe(true)
    expect(shouldPlayRevealShow({ sawLocked: false, seenBefore: true })).toBe(false)
  })

  it('is remembered per member and tree', () => {
    expect(seenRevealShow(1, 'personal')).toBe(false)
    rememberRevealShow(1, 'personal')
    expect(seenRevealShow(1, 'personal')).toBe(true)
    expect(seenRevealShow(1, 'public')).toBe(false)
    expect(seenRevealShow(2, 'personal')).toBe(false)
  })

  it('drops the cards one after another after the lights, all landed by the end of the show', () => {
    expect(cardDelays(0)).toEqual([])
    expect(cardDelays(1)).toEqual([LIGHTS_MS])
    for (const n of [2, 3, 7, 61, 500]) {
      const delays = cardDelays(n)
      expect(delays).toHaveLength(n)
      expect(delays[0]).toBe(LIGHTS_MS)
      for (let i = 1; i < n; i++) expect(delays[i]).toBeGreaterThanOrEqual(delays[i - 1])
      expect(delays[n - 1] + DROP_MS).toBeLessThanOrEqual(SHOW_MS)
    }
    // Few cards keep a gap you can see.
    expect(cardDelays(3)[1] - cardDelays(3)[0]).toBe(MAX_STEP_MS)
  })
})

describe('the reveal time in the hint over a letter to everyone', () => {
  it('reads like a sentence, in Korean time', () => {
    // 09:00Z is 18:00 in Korea, a Thursday.
    expect(formatRevealDay(Date.parse('2026-12-17T09:00:00Z'))).toBe('12월 17일 (목) 오후 6시')
    expect(formatRevealDay(Date.parse('2026-12-17T09:30:00Z'))).toBe('12월 17일 (목) 오후 6시 30분')
    // Midnight and noon, and the day turning over in Korea before it does in UTC.
    expect(formatRevealDay(Date.parse('2026-12-17T15:00:00Z'))).toBe('12월 18일 (금) 오전 12시')
    expect(formatRevealDay(Date.parse('2026-12-17T03:05:00Z'))).toBe('12월 17일 (목) 오후 12시 5분')
  })

  it('falls back to the planned time while loading', () => {
    expect(publicLetterHint(null)).toBe('12월 17일 18:00에 공용 트리가 열리면 모두가 함께 읽어요')
    expect(publicLetterHint(Date.parse('2026-12-24T11:00:00Z'))).toBe(
      '12월 24일 (목) 오후 8시에 공용 트리가 열리면 모두가 함께 읽어요',
    )
  })
})

describe('letters as pictures', () => {
  // Every visible character 10px wide, so a 100px line holds 10.
  const measure = (text: string) => graphemeCount(text) * 10

  it('keeps the writer’s line breaks and blank lines', () => {
    expect(wrapText('메리\n\n크리스마스', 100, measure)).toEqual(['메리', '', '크리스마스'])
    expect(wrapText('a\r\nb', 100, measure)).toEqual(['a', 'b'])
  })

  it('breaks between words, dropping the space at the break', () => {
    expect(wrapText('고마워요 정말 많이 고마워요', 80, measure)).toEqual(['고마워요 정말', '많이 고마워요'])
  })

  it('cuts a run longer than a line between visible characters, never inside an emoji', () => {
    const lines = wrapText('👨‍👩‍👧‍👦🇰🇷' + '메'.repeat(28), 100, measure)
    expect(lines).toEqual(['👨‍👩‍👧‍👦🇰🇷' + '메'.repeat(8), '메'.repeat(10), '메'.repeat(10)])
    expect(lines.every((line) => measure(line) <= 100)).toBe(true)
  })

  it('keeps nothing of a letter out, and leaves no empty lines at the end', () => {
    const text = 'a'.repeat(57) + ' 끝\n\n'
    const lines = wrapText(text, 100, measure)
    expect(lines.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''))
    expect(lines.at(-1)).toBe('a'.repeat(7) + ' 끝')
  })

  const maxHeight = MAX_PAGE_PX / SCALE
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`)

  it('puts short letters on one page, in order', () => {
    const pages = layoutPages([lines(3), lines(5), lines(1)], { titled: true, maxHeight })
    expect(pages).toHaveLength(1)
    expect(pages[0].pieces.map((p) => p.letter)).toEqual([0, 1, 2])
    expect(pages[0].pieces.every((p) => p.first && p.last)).toBe(true)
    const content = pieceHeight(3, true, true) + pieceHeight(5, true, true) + pieceHeight(1, true, true) + 2 * IMAGE.gap
    expect(pages[0].height).toBe(content + 2 * IMAGE.pad + IMAGE.headerHeight + IMAGE.footerHeight)
  })

  it('starts a new page when the next letter does not fit, and never makes a page too tall', () => {
    const letters = Array.from({ length: 61 }, () => lines(17))
    const pages = layoutPages(letters, { titled: true, maxHeight })
    expect(pages.length).toBeGreaterThan(1)
    expect(pages.every((page) => page.height * SCALE <= MAX_PAGE_PX)).toBe(true)
    expect(pages.every((page) => page.height * SCALE * IMAGE.width * SCALE <= 16_777_216)).toBe(true)
    expect(pages.flatMap((page) => page.pieces.map((p) => p.letter))).toEqual(letters.map((_, i) => i))
  })

  it('splits a letter taller than a page, To on its first part and From on its last', () => {
    const tall = lines(400)
    const pages = layoutPages([lines(2), tall], { titled: false, maxHeight })
    const pieces = pages.flatMap((page) => page.pieces).filter((p) => p.letter === 1)
    expect(pieces.length).toBeGreaterThan(1)
    expect(pieces.map((p) => p.first)).toEqual(pieces.map((_, i) => i === 0))
    expect(pieces.map((p) => p.last)).toEqual(pieces.map((_, i) => i === pieces.length - 1))
    expect(pieces.flatMap((p) => p.lines)).toEqual(tall)
    expect(pages.every((page) => page.height <= maxHeight)).toBe(true)
  })

  it('names the files after the member, without characters a phone refuses', () => {
    expect(imageFileName('김민준', 3)).toBe('rollingpaper-김민준-3.png')
    expect(imageFileName('a/b:c d', 'card1')).toBe('rollingpaper-abcd-card1.png')
    expect(imageFileName('', 1)).toBe('rollingpaper-me-1.png')
  })
})
