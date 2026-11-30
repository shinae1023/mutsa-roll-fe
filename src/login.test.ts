import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, changeCode, errorMessage, getSession, login, SESSION_KEY } from './api'
import { confirmProblem, entryCodeProblem, isValidEntryCode } from './entryCode'
import { removeByPrefix, save } from './storage'

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })
const session = {
  accessToken: 'a',
  refreshToken: 'r',
  member: { id: 5, name: '김민준', part: 'FRONTEND', staff: false, president: false },
  mustChangeCode: true,
}

describe('a chosen entry code', () => {
  it('is six digits, the first not 0', () => {
    for (const code of ['123456', '900001', '100000', '999999']) expect(isValidEntryCode(code), code).toBe(true)
    for (const code of ['012345', '12345', '1234567', '12a456', ' 123456', '123456 ', '', '１２３４５６']) {
      expect(isValidEntryCode(code), code).toBe(false)
    }
  })

  it('says what is wrong in Korean, and nothing while empty or fine', () => {
    expect(entryCodeProblem('')).toBeNull()
    expect(entryCodeProblem('123456')).toBeNull()
    expect(entryCodeProblem('0')).toBe('첫 자리는 0이 될 수 없어요.')
    expect(entryCodeProblem('012345')).toBe('첫 자리는 0이 될 수 없어요.')
    expect(entryCodeProblem('12345')).toBe('6자리 숫자로 정해 주세요.')
    expect(entryCodeProblem('12a456')).toBe('숫자만 입력해 주세요.')
    expect(entryCodeProblem(' 123456')).toBe('숫자만 입력해 주세요.')
  })

  it('must be typed the same twice', () => {
    expect(confirmProblem('123456', '')).toBeNull()
    expect(confirmProblem('123456', '123456')).toBeNull()
    expect(confirmProblem('123456', '123457')).toMatch(/서로 달라요/)
  })
})

describe('logging in and changing the given code', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const sent = (i = 0) => ({ url: fetchMock.mock.calls[i][0], body: JSON.parse(fetchMock.mock.calls[i][1]!.body as string) })

  beforeEach(() => vi.stubGlobal('fetch', fetchMock))
  afterEach(() => {
    removeByPrefix('rp:')
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('keeps mustChangeCode in the stored session, so a reload still asks for a new code', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, session))
    await expect(login('김민준', 'SAMPLE-8RAF6YUD')).resolves.toEqual(session)
    expect(sent()).toEqual({ url: '/api/auth/login', body: { name: '김민준', entryCode: 'SAMPLE-8RAF6YUD' } })
    expect(getSession()).toEqual(session)
    expect(getSession()!.mustChangeCode).toBe(true)
  })

  it('still fails on a wrong code', async () => {
    fetchMock.mockResolvedValueOnce(reply(401, { status: 401, error: 'Unauthorized' }))
    await expect(login('김민준', '999999')).rejects.toEqual(new ApiError(401))
    expect(getSession()).toBeNull()
  })

  it('sends the new code with the access token and replaces the stored session with the new one', async () => {
    save(SESSION_KEY, session)
    const renewed = { ...session, accessToken: 'a2', refreshToken: 'r2', mustChangeCode: false }
    fetchMock.mockResolvedValueOnce(reply(200, renewed))
    await expect(changeCode('271828')).resolves.toEqual(renewed)

    expect(sent()).toEqual({ url: '/api/auth/change-code', body: { newCode: '271828' } })
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer a' },
    })
    expect(getSession()).toEqual(renewed)
  })

  it("keeps the old session on a refusal and passes on the server's Korean reason, not its English defaults", async () => {
    save(SESSION_KEY, session)
    fetchMock.mockResolvedValueOnce(reply(409, { status: 409, message: '다른 코드를 골라 주세요' }))
    await expect(changeCode('271828')).rejects.toEqual(new ApiError(409, '다른 코드를 골라 주세요'))
    fetchMock.mockResolvedValueOnce(reply(400, { reason: '코드는 6자리 숫자여야 해요' }))
    await expect(changeCode('012345')).rejects.toMatchObject({ status: 400, reason: '코드는 6자리 숫자여야 해요' })
    fetchMock.mockResolvedValueOnce(reply(403, { error: 'Forbidden', message: 'No message available' }))
    await expect(changeCode('271828')).rejects.toMatchObject({ status: 403, reason: undefined })
    expect(getSession()).toEqual(session)
  })
})

describe('too many tries', () => {
  it("shows the server's wait message, or a general one", () => {
    expect(errorMessage(new ApiError(429, '입장코드를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.'))).toBe(
      '입장코드를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.',
    )
    expect(errorMessage(new ApiError(429))).toBe('시도가 너무 많아요. 잠시 후 다시 해 주세요.')
  })
})
