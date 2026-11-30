import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, getSession, getTree, SESSION_KEY } from './api'
import { loadDraft, newSubmissionKey, saveDraft, submitDraft } from './draft'
import { removeByPrefix, save } from './storage'
import { graphemeCount, isBlankContent } from './text'
import { MAX_PER_ROW, MIN_ROWS, treeRows } from './tree'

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

describe('talking to the server', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const draft = { content: '메리', stationery: 'HOLLY' as const, anonymous: true }
  const sentKeys = () => fetchMock.mock.calls.map((c) => JSON.parse(c[1]!.body as string).submissionKey)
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

  it('shows only the count while the server says the tree is locked', async () => {
    fetchMock.mockResolvedValueOnce(reply(403)).mockResolvedValueOnce(reply(200, { receivedCount: 3 }))
    await expect(getTree()).resolves.toEqual({ revealed: false, count: 3 })
  })
})
