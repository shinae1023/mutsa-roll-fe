import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, getSession, getTree, SESSION_KEY } from './api'
import { layerWidth } from './ChristmasTree'
import { formatRemaining, formatRevealAt, splitRemaining } from './countdown'
import { loadDraft, newSubmissionKey, saveDraft, submitDraft } from './draft'
import { groupRecipients } from './screens/People'
import { removeByPrefix, save } from './storage'
import { graphemeCount, isBlankContent } from './text'
import { MAX_PER_ROW, MIN_ROWS, treeRows } from './tree'
import type { Member } from './types'

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

describe('visible characters', () => {
  it('counts family, flag and combined emoji as one each', () => {
    expect(graphemeCount('👨‍👩‍👧‍👦🇰🇷👍🏽é한')).toBe(5)
    expect(graphemeCount('👨‍👩‍👧‍👦'.repeat(500))).toBe(500)
  })

  it('treats whitespace and invisible characters only as blank', () => {
    expect(isBlankContent('')).toBe(true)
    expect(isBlankContent(' \n\t　​ ')).toBe(true)
    expect(isBlankContent(' a ')).toBe(false)
    expect(isBlankContent('🎄')).toBe(false)
  })
})

describe('tree layout', () => {
  it('keeps its shape without cards', () => {
    expect(treeRows([])).toHaveLength(MIN_ROWS)
  })

  it('holds every card once, in order, never more than fit side by side', () => {
    for (const n of [1, 3, 6, 7, 10, 61, 200]) {
      const cards = Array.from({ length: n }, (_, i) => i)
      const rows = treeRows(cards)
      expect(rows.flat()).toEqual(cards)
      expect(Math.max(...rows.map((row) => row.length))).toBeLessThanOrEqual(MAX_PER_ROW)
    }
  })
})

describe('name card groups', () => {
  const member = (id: number, part: Member['part'], staff = false, president = false): Member => ({
    id,
    name: `m${id}`,
    part,
    staff,
    president,
  })

  it('splits into 운영진 (president first) and 아기사자, listing everyone once', () => {
    const president = member(1, 'BACKEND', true, true)
    const groups = groupRecipients([member(2, 'FRONTEND'), member(4, 'FRONTEND', true), president, member(3, 'BACKEND')])

    expect(groups.map((g) => [g.title, g.members.map((m) => m.id)])).toEqual([
      ['운영진', [1, 4]],
      ['아기사자', [2, 3]],
    ])
  })

  it('never lists the 테스트 account', () => {
    const test = { ...member(9, 'BACKEND'), name: '테스트' }
    const groups = groupRecipients([member(2, 'FRONTEND'), test, { ...member(8, 'BACKEND', true), name: ' 테스트 ' }])
    expect(groups.flatMap((g) => g.members.map((m) => m.id))).toEqual([2])
  })

  it('leaves out empty groups', () => {
    expect(groupRecipients([member(2, 'FRONTEND')]).map((g) => g.title)).toEqual(['아기사자'])
    expect(groupRecipients([])).toEqual([])
  })
})

describe('talking to the server', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const draft = { content: '메리', stationery: 'HOLLY' as const, anonymous: true }
  // Only the writes: after a success the app also reloads the list of my papers, a request without a body.
  const sentKeys = () =>
    fetchMock.mock.calls.filter((c) => c[1]?.body).map((c) => JSON.parse(c[1]!.body as string).submissionKey)
  const submit = () => submitDraft(1, 2, { ...loadDraft(1, 2), ...draft })

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    save(SESSION_KEY, { accessToken: 'old', refreshToken: 'r', member: { id: 1 } })
    saveDraft(1, 2, { ...loadDraft(1, 2), ...draft })
  })
  afterEach(() => {
    removeByPrefix('rp:')
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('makes keys without crypto.randomUUID, which plain HTTP lacks', () => {
    expect(newSubmissionKey()).toMatch(/^[0-9a-f]{32}$/)
    expect(newSubmissionKey()).not.toBe(newSubmissionKey())
  })

  it('resends with the same key until success, then uses a new one', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(submit()).rejects.toEqual(new ApiError(0))
    fetchMock.mockResolvedValueOnce(reply(500))
    await expect(submit()).rejects.toEqual(new ApiError(500))
    fetchMock.mockResolvedValueOnce(reply(200, draft))
    await expect(submit()).resolves.toEqual({ sent: true })

    const [first, second, third] = sentKeys()
    expect([second, third]).toEqual([first, first])
    expect(loadDraft(1, 2).content).toBe('')
    expect(loadDraft(1, 2).submissionKey).not.toBe(first)
  })

  it('keeps edited text, under a new key, when the earlier attempt turns out to have arrived', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { ...draft, content: '처음 글' }))
    const result = await submit()

    expect(result.sent).toBe(false)
    expect(loadDraft(1, 2).content).toBe('메리')
    expect(loadDraft(1, 2).submissionKey).not.toBe(sentKeys()[0])
  })

  it('renews an expired access token and repeats the request', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(401))
      .mockResolvedValueOnce(reply(200, { accessToken: 'new' }))
      .mockResolvedValueOnce(reply(200, []))
    await expect(getTree()).resolves.toEqual({ revealed: true, cards: [] })

    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh')
    expect(fetchMock.mock.calls[2][1]!.headers).toMatchObject({ Authorization: 'Bearer new' })
    expect(getSession()!.accessToken).toBe('new')
  })

  it('logs out when the refresh token is no longer valid, but not when the network fails', async () => {
    fetchMock.mockResolvedValueOnce(reply(401)).mockRejectedValueOnce(new TypeError('offline'))
    await expect(getTree()).rejects.toEqual(new ApiError(0))
    expect(getSession()).not.toBeNull()

    fetchMock.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(401))
    await expect(getTree()).rejects.toEqual(new ApiError(401))
    expect(getSession()).toBeNull()
  })

  it('tells nothing, not even the count, while the server says the tree is locked', async () => {
    fetchMock.mockResolvedValueOnce(reply(403))
    await expect(getTree()).resolves.toEqual({ revealed: false })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/received-papers')
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/count'))).toBe(false)
  })

  it('does not take other refusals for a locked tree', async () => {
    fetchMock.mockResolvedValueOnce(reply(500))
    await expect(getTree()).rejects.toEqual(new ApiError(500))
  })
})

describe('countdown', () => {
  it('splits the time left into days, hours, minutes and seconds, rounding seconds up', () => {
    expect(splitRemaining(((16 * 24 + 5) * 3600 + 12 * 60 + 8) * 1000 + 1)).toEqual({ days: 16, hours: 5, minutes: 12, seconds: 9 })
    expect(splitRemaining(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 })
  })

  it('shows days only while there are some', () => {
    expect(formatRemaining(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000)).toBe('2일 03:04:05')
    expect(formatRemaining(59_000)).toBe('00:00:59')
  })

  it('names the reveal time in Korean time', () => {
    expect(formatRevealAt(new Date('2026-12-17T09:00:00Z'))).toBe('12월 17일 오후 6시')
  })
})

describe('tree shape', () => {
  it('widens every layer down to a full-width bottom, however tall the tree', () => {
    for (const layers of [4, 5, 8, 16, 40]) {
      const widths = Array.from({ length: layers }, (_, i) => layerWidth(i, layers))
      widths.slice(1).forEach((w, i) => expect(w).toBeGreaterThan(widths[i]))
      expect(widths.at(-1)).toBe(100)
      // Layers holding four cards stay wide enough for them.
      widths.slice(3).forEach((w) => expect(w).toBeGreaterThanOrEqual(82))
    }
  })
})
