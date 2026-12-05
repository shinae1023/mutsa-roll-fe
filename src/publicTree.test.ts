import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  cachedAnswer,
  fetchFresh,
  forgetAnswers,
  getMyPapers,
  getMyPublicLetters,
  getPublicTree,
  getRecipients,
  getTree,
  refreshAnswers,
  SESSION_KEY,
  setCardShared,
  shareErrorMessage,
  writePaper,
  writePublicLetter,
} from './api'
import { loadDraft, saveDraft, submitDraft } from './draft'
import { fromLabel, mergeMyLetters, publicCardLabels } from './letters'
import { removeByPrefix, save } from './storage'
import type { MyPaper, MyPublicLetter, PublicCard } from './types'

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

describe('labels on the public tree', () => {
  const card = (patch: Partial<PublicCard>): PublicCard => ({
    id: '1',
    kind: 'LETTER',
    content: '메리 크리스마스',
    stationery: 'HOLLY',
    ...patch,
  })

  it('labels a letter hung on the public tree, from its writer or 익명', () => {
    expect(publicCardLabels(card({}))).toEqual({ to: '🌲 공용 트리에 건 편지', from: 'From. 익명', shared: false })
    expect(publicCardLabels(card({ senderName: '홍대표' }))).toEqual({
      to: '🌲 공용 트리에 건 편지',
      from: 'From. 홍대표',
      shared: false,
    })
  })

  it('addresses a shared paper to the one who received it, keeping the sender as it was', () => {
    expect(publicCardLabels(card({ kind: 'SHARED', recipientName: '김민준' }))).toEqual({
      to: 'To. 김민준',
      from: 'From. 익명',
      shared: true,
    })
    expect(publicCardLabels(card({ kind: 'SHARED', recipientName: '김민준', senderName: '박프론' })).from).toBe(
      'From. 박프론',
    )
  })

  it('names the sender or 익명', () => {
    expect(fromLabel()).toBe('From. 익명')
    expect(fromLabel('홍대표')).toBe('From. 홍대표')
  })
})

describe('my letters in one list', () => {
  const recipient = { id: 2, name: '박프론', part: 'FRONTEND' as const, staff: true, president: false }
  const paper = (id: string, createdAt: string): MyPaper => ({
    id,
    recipient,
    content: id,
    stationery: 'HOLLY',
    anonymous: false,
    createdAt,
  })
  const letter = (id: string, createdAt: string): MyPublicLetter => ({
    id,
    content: id,
    stationery: 'SNOWY_NIGHT',
    anonymous: true,
    createdAt,
  })

  it('merges papers and letters to everyone, newest first', () => {
    const merged = mergeMyLetters(
      [paper('p2', '2026-12-05T10:00:00Z'), paper('p1', '2026-12-01T10:00:00Z')],
      [letter('a2', '2026-12-06T10:00:00Z'), letter('a1', '2026-12-03T10:00:00+09:00')],
    )
    expect(merged.map((l) => `${l.kind}:${l.id}`)).toEqual(['all:a2', 'paper:p2', 'all:a1', 'paper:p1'])
  })

  it("keeps the server's order for the same instant, and copes with either list empty", () => {
    const same = '2026-12-05T10:00:00Z'
    expect(mergeMyLetters([paper('p1', same), paper('p2', same)], []).map((l) => l.id)).toEqual(['p1', 'p2'])
    expect(mergeMyLetters([], [letter('a1', same)]).map((l) => l.kind)).toEqual(['all'])
    expect(mergeMyLetters([], [])).toEqual([])
  })
})

describe('the public tree on the server', () => {
  const fetchMock = vi.fn<typeof fetch>()
  /** Every request as "METHOD path". */
  const asked = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)
  const bodyOf = (path: string) =>
    JSON.parse(fetchMock.mock.calls.find(([url, init]) => url === path && init?.body)![1]!.body as string)

  /** Answers by path; anything else gets an empty list. */
  function serve(routes: Record<string, () => Response>) {
    fetchMock.mockImplementation(async (url, init) => {
      const route = routes[`${init?.method ?? 'GET'} ${url}`]
      return route ? route() : reply(200, [])
    })
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    save(SESSION_KEY, { accessToken: 'a', refreshToken: 'r', member: { id: 1 } })
  })
  afterEach(() => {
    forgetAnswers()
    removeByPrefix('rp:')
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('is locked until the reveal, like a personal tree', async () => {
    serve({ 'GET /api/public-tree': () => reply(403) })
    await expect(getPublicTree()).resolves.toEqual({ revealed: false })

    const cards = [{ id: '7', kind: 'SHARED', content: 'hi', stationery: 'HOLLY', recipientName: '김민준' }]
    serve({ 'GET /api/public-tree': () => reply(200, cards) })
    await expect(getPublicTree()).resolves.toEqual({ revealed: true, cards })

    serve({ 'GET /api/public-tree': () => reply(500) })
    await expect(getPublicTree()).rejects.toEqual(new ApiError(500))
  })

  it('shares with PUT and unshares with DELETE, then reloads both trees', async () => {
    const before = { revealed: true, cards: [{ id: 'x', shared: false }] }
    serve({ 'GET /api/received-papers': () => reply(200, before.cards) })
    await fetchFresh(getTree)
    await fetchFresh(getPublicTree)

    serve({
      'PUT /api/received-papers/x/share': () => reply(204),
      'DELETE /api/received-papers/x/share': () => reply(204),
      'GET /api/received-papers': () => reply(200, [{ id: 'x', shared: true }]),
    })
    await expect(setCardShared('x', true)).resolves.toBeUndefined()
    // Both trees are asked for again right away, for the screen that comes next.
    await expect.poll(() => cachedAnswer(getTree)).toEqual({ revealed: true, cards: [{ id: 'x', shared: true }] })
    await expect.poll(() => asked().filter((a) => a === 'GET /api/public-tree').length).toBe(2)

    await setCardShared('x', false)
    expect(asked()).toContain('PUT /api/received-papers/x/share')
    expect(asked()).toContain('DELETE /api/received-papers/x/share')
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!
    expect(put[1]!.headers).toMatchObject({ Authorization: 'Bearer a' })
    expect(put[1]!.body).toBeUndefined()
  })

  it('keeps the trees as they were when sharing is refused, and says why in Korean', async () => {
    serve({ 'GET /api/received-papers': () => reply(200, []) })
    await fetchFresh(getTree)
    serve({ 'PUT /api/received-papers/x/share': () => reply(403) })
    const refused = await setCardShared('x', true).catch((error: unknown) => error)

    expect(refused).toEqual(new ApiError(403))
    expect(cachedAnswer(getTree)).toEqual({ revealed: true, cards: [] })
    expect(shareErrorMessage(refused)).toBe('트리가 열린 뒤에 공유할 수 있어요.')
    expect(shareErrorMessage(new ApiError(404))).toBe('이 카드를 찾을 수 없어요.')
    expect(shareErrorMessage(new ApiError(0))).toBe('연결이 불안정해요. 잠시 후 다시 시도해 주세요.')
  })

  it('sends a letter to everyone with its own draft and key, then reloads my letters to everyone', async () => {
    const letter = { content: '모두 메리 크리스마스', stationery: 'SNOWY_NIGHT' as const, anonymous: true }
    saveDraft(1, 2, { ...loadDraft(1, 2), content: '박프론에게' })
    saveDraft(1, 'all', { ...loadDraft(1, 'all'), ...letter })
    const key = loadDraft(1, 'all').submissionKey
    expect(loadDraft(1, 2).submissionKey).not.toBe(key)
    serve({ 'POST /api/public-letters': () => reply(201, { id: 'l1', ...letter }) })
    await fetchFresh(getMyPublicLetters)
    await expect(submitDraft(1, 'all', { ...loadDraft(1, 'all'), ...letter })).resolves.toEqual({ sent: true })

    expect(bodyOf('/api/public-letters')).toEqual({ submissionKey: key, ...letter })
    expect(asked()).not.toContain('POST /api/rolling-papers')
    await expect.poll(() => asked().filter((a) => a === 'GET /api/public-letters/mine').length).toBe(2)
    // Done with that draft only; the one to 박프론 stays.
    expect(loadDraft(1, 'all').content).toBe('')
    expect(loadDraft(1, 2).content).toBe('박프론에게')
  })

  it('puts a letter just written at the top of my remembered lists at once, before the server answers again', async () => {
    const recipient = { id: 2, name: '박프론', part: 'FRONTEND', staff: true, president: false }
    const older = { id: 'p0', recipient, content: '예전 편지', stationery: 'HOLLY', anonymous: false, createdAt: '2026-12-01T00:00:00Z' }
    let release: () => void = () => {}
    const slowMine = new Promise<void>((resolve) => (release = resolve))
    let mineCalls = 0
    fetchMock.mockImplementation(async (url, init) => {
      const key = `${init?.method ?? 'GET'} ${url}`
      if (key === 'GET /api/rolling-papers/mine') {
        if (++mineCalls > 1) await slowMine
        return reply(200, [older])
      }
      if (key === 'GET /api/recipients') return reply(200, [recipient])
      if (key === 'POST /api/rolling-papers')
        return reply(201, { id: 'p1', recipientId: 2, content: '새 편지', stationery: 'SNOWY_NIGHT', anonymous: true })
      if (key === 'POST /api/public-letters')
        return reply(201, { id: 'l1', content: '트리에', stationery: 'HOLLY', anonymous: false })
      return reply(200, [])
    })
    await fetchFresh(getRecipients)
    await fetchFresh(getMyPapers)
    await fetchFresh(getMyPublicLetters)

    await writePaper({ submissionKey: 'k', recipientId: 2, content: '새 편지', stationery: 'SNOWY_NIGHT', anonymous: true })
    // The server's list is still on its way, but the new paper is already there, with its recipient's card.
    expect(cachedAnswer(getMyPapers)?.map((p) => p.id)).toEqual(['p1', 'p0'])
    expect(cachedAnswer(getMyPapers)?.[0]).toMatchObject({ recipient, content: '새 편지', anonymous: true })
    release()

    await writePublicLetter({ submissionKey: 'k2', content: '트리에', stationery: 'HOLLY', anonymous: false })
    expect(cachedAnswer(getMyPublicLetters)?.[0]).toMatchObject({ id: 'l1', content: '트리에' })
  })

  it('a refusal after the reveal is 작성이 마감되었어요, and the key is kept for a resend', async () => {
    const letter = { content: '늦었나요', stationery: 'HOLLY' as const, anonymous: false }
    saveDraft(1, 'all', { ...loadDraft(1, 'all'), ...letter })
    const key = loadDraft(1, 'all').submissionKey
    serve({ 'POST /api/public-letters': () => reply(409) })
    await expect(submitDraft(1, 'all', { ...loadDraft(1, 'all'), ...letter })).rejects.toEqual(new ApiError(409))
    expect(loadDraft(1, 'all')).toMatchObject({ submissionKey: key, ...letter })
  })
})

describe('refreshing a remembered answer', () => {
  afterEach(() => forgetAnswers())

  it('does not let an answer already on its way bring the old state back', async () => {
    let finishOld: (value: string[]) => void = () => {}
    let calls = 0
    const fetcher = () => (++calls === 1 ? new Promise<string[]>((resolve) => (finishOld = resolve)) : Promise.resolve(['new']))
    const old = fetchFresh(fetcher)
    refreshAnswers(fetcher)
    await expect.poll(() => cachedAnswer(fetcher)).toEqual(['new'])
    finishOld(['old'])
    await old
    expect(cachedAnswer(fetcher)).toEqual(['new'])
    expect(calls).toBe(2)
  })

  it('leaves other answers alone', async () => {
    const other = vi.fn(async () => ['mine'])
    const target = vi.fn(async () => ['tree'])
    await fetchFresh(other)
    await fetchFresh(target)
    refreshAnswers(target)
    expect(cachedAnswer(other)).toEqual(['mine'])
    expect(other).toHaveBeenCalledTimes(1)
    expect(target).toHaveBeenCalledTimes(2)
    expect(cachedAnswer(getMyPapers)).toBeUndefined()
  })
})
