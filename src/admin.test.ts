import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  adminErrorMessage,
  ApiError,
  cachedAnswer,
  forgetAnswers,
  getRevealSetting,
  resetRevealAt,
  SESSION_KEY,
  setRevealAt,
} from './api'
import { confirmRevealChange, confirmRevealReset, formatKst, fromKstInputs, toKstInputs } from './reveal'
import { screenOf, tabOf, TABS, TREE_VIEWS } from './routes'
import { removeByPrefix, save } from './storage'

const at = (iso: string) => Date.parse(iso)

describe('reveal time in Korean time, whatever the phone', () => {
  const originalTz = process.env.TZ
  afterEach(() => {
    process.env.TZ = originalTz
  })

  for (const zone of ['Asia/Seoul', 'UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
    it(`reads and writes the inputs as KST on a phone in ${zone}`, () => {
      process.env.TZ = zone
      // The zone really is in effect: the phone's own clock reading of the same instant differs between zones.
      const localHour = new Date(at('2026-12-17T09:00:00Z')).getHours()
      expect(localHour).toBe({ 'Asia/Seoul': 18, UTC: 9, 'America/Los_Angeles': 1, 'Pacific/Kiritimati': 23 }[zone])

      expect(toKstInputs(at('2026-12-17T09:00:00Z'))).toEqual({ date: '2026-12-17', time: '18:00' })
      // Past midnight in Korea is still the day before in UTC.
      expect(toKstInputs(new Date('2026-12-16T15:30:00Z'))).toEqual({ date: '2026-12-17', time: '00:30' })

      expect(fromKstInputs('2026-12-17', '18:00')).toBe('2026-12-17T18:00:00+09:00')
      expect(at(fromKstInputs('2026-12-17', '18:00')!)).toBe(at('2026-12-17T09:00:00Z'))
      expect(at(fromKstInputs('2026-12-17', '00:30')!)).toBe(at('2026-12-16T15:30:00Z'))
      expect(formatKst(at('2026-12-17T09:00:00Z'))).toBe('2026년 12월 17일 (목) 오후 6:00')
    })
  }

  it('goes both ways without losing a minute', () => {
    for (const iso of ['2026-12-17T09:00:00Z', '2026-12-31T14:59:00Z', '2026-12-31T15:00:00Z', '2027-01-01T03:07:00Z']) {
      const { date, time } = toKstInputs(at(iso))
      expect(at(fromKstInputs(date, time)!)).toBe(at(iso))
    }
  })

  it('accepts seconds from a browser that adds them, and nothing that is not a real date and time', () => {
    expect(fromKstInputs('2026-12-17', '18:00:00')).toBe('2026-12-17T18:00:00+09:00')
    for (const [date, time] of [
      ['', '18:00'],
      ['2026-12-17', ''],
      ['2026-02-30', '18:00'],
      ['2026-13-01', '18:00'],
      ['2026-12-17', '24:00'],
      ['2026-12-17', '18:60'],
      ['17.12.2026', '18:00'],
      ['2026-12-17', '6:00 PM'],
    ]) {
      expect(fromKstInputs(date, time), `${date} ${time}`).toBeNull()
    }
  })

  it('names it with the weekday and a 12 hour clock', () => {
    expect(formatKst(at('2026-12-16T15:00:00Z'))).toBe('2026년 12월 17일 (목) 오전 12:00')
    expect(formatKst(at('2026-12-17T03:05:00Z'))).toBe('2026년 12월 17일 (목) 오후 12:05')
    expect(formatKst(at('2026-12-20T00:30:00Z'))).toBe('2026년 12월 20일 (일) 오전 9:30')
  })
})

describe('asking before the reveal time changes', () => {
  const now = at('2026-12-05T03:00:00Z')
  const future = at('2026-12-17T09:00:00Z')
  const later = at('2026-12-18T09:30:00Z')
  const past = at('2026-12-05T02:00:00Z')

  it('only asks when the trees stay locked', () => {
    expect(confirmRevealChange(later, future, now)).toBe('공개 시각을 2026년 12월 18일 (금) 오후 6:30으로 바꿀까요?')
    expect(confirmRevealChange(future, later, now)).toBe('공개 시각을 2026년 12월 17일 (목) 오후 6:00로 바꿀까요?')
  })

  it('warns that a past time opens the trees and closes writing at once', () => {
    expect(confirmRevealChange(past, future, now)).toContain('지금 바로 트리가 열리고 편지 쓰기가 마감돼요.')
    expect(confirmRevealChange(now, future, now)).toContain('지금 바로 트리가 열리고 편지 쓰기가 마감돼요.')
  })

  it('warns that a future time locks trees already open again', () => {
    const message = confirmRevealChange(future, past, now)
    expect(message).toContain('열려 있던 트리가 다시 잠기고 편지를 다시 쓸 수 있어요.')
    expect(message).not.toContain('마감')
  })

  it('warns nothing when open trees stay open', () => {
    expect(confirmRevealChange(past - 1000, past, now)).not.toContain('\n')
  })

  it('says the same about going back to the default', () => {
    expect(confirmRevealReset(future, later, now)).toBe('공개 시각을 기본값(2026년 12월 17일 (목) 오후 6:00)으로 되돌릴까요?')
    expect(confirmRevealReset(past, future, now)).toContain('지금 바로 트리가 열리고 편지 쓰기가 마감돼요.')
    expect(confirmRevealReset(future, past, now)).toContain('열려 있던 트리가 다시 잠기고 편지를 다시 쓸 수 있어요.')
  })
})

describe('the president page route', () => {
  it('is only for the president', () => {
    expect(screenOf('#/admin', true)).toEqual({ kind: 'admin' })
    expect(screenOf('#/admin', false)).toEqual({ kind: 'tab', hash: '#/people' })
  })

  it('leaves the other routes as they were', () => {
    for (const president of [true, false]) {
      expect(screenOf('#/tree', president)).toEqual({ kind: 'tab', hash: '#/tree' })
      expect(screenOf('#/public', president)).toEqual({ kind: 'tab', hash: '#/public' })
      expect(screenOf('#/write/12', president)).toEqual({ kind: 'write', target: 12 })
      expect(screenOf('#/write/all', president)).toEqual({ kind: 'write', target: 'all' })
      expect(screenOf('', president)).toEqual({ kind: 'tab', hash: '#/people' })
      expect(screenOf('#/admin/x', president)).toEqual({ kind: 'tab', hash: '#/people' })
    }
  })
})

describe('the tree tab', () => {
  it('holds both my tree and the shared one', () => {
    expect(TABS.map((t) => t.label)).toEqual(['편지 쓰기', '내가 쓴 편지', '트리'])
    expect(TREE_VIEWS.map((v) => v.hash)).toEqual(['#/tree', '#/public'])
    expect(tabOf('#/tree')).toBe('#/tree')
    expect(tabOf('#/public')).toBe('#/tree')
    expect(tabOf('#/mine')).toBe('#/mine')
  })
})

describe('the president page talking to the server', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const setting = {
    revealAt: '2026-12-18T09:30:00Z',
    defaultRevealAt: '2026-12-17T09:00:00Z',
    overridden: true,
    now: '2026-12-05T03:00:00Z',
  }
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
  const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), init: init! }))

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    save(SESSION_KEY, { accessToken: 'president-token', refreshToken: 'r', member: { id: 1, president: true } })
    // The admin endpoint answers the setting; the screens that depend on the reveal get what they always get.
    fetchMock.mockImplementation(async (url) => {
      const path = String(url)
      if (path === '/api/admin/reveal') return reply(200, setting)
      if (path === '/api/reveal') return reply(200, { revealAt: setting.revealAt, now: setting.now })
      return reply(403, {})
    })
  })
  afterEach(() => {
    forgetAnswers()
    removeByPrefix('rp:')
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('reads the setting with the bearer token', async () => {
    await expect(getRevealSetting()).resolves.toEqual(setting)
    const [{ url, init }] = calls()
    expect(url).toBe('/api/admin/reveal')
    expect(init.method).toBe('GET')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer president-token' })
  })

  it('sends a new time with PUT, and loads everything that depends on the reveal again', async () => {
    await expect(setRevealAt('2026-12-18T18:30:00+09:00')).resolves.toEqual(setting)
    const [put, ...after] = calls()
    expect(put.url).toBe('/api/admin/reveal')
    expect(put.init.method).toBe('PUT')
    expect(put.init.headers).toMatchObject({ Authorization: 'Bearer president-token', 'Content-Type': 'application/json' })
    expect(JSON.parse(put.init.body as string)).toEqual({ revealAt: '2026-12-18T18:30:00+09:00' })
    expect(after.map((c) => c.url).sort()).toEqual(['/api/public-tree', '/api/received-papers', '/api/reveal'])
    expect(cachedAnswer(getRevealSetting)).toEqual(setting)
  })

  it('goes back to the default with DELETE', async () => {
    await expect(resetRevealAt()).resolves.toEqual(setting)
    const [del, ...after] = calls()
    expect(del.url).toBe('/api/admin/reveal')
    expect(del.init.method).toBe('DELETE')
    expect(del.init.body).toBeUndefined()
    expect(del.init.headers).toMatchObject({ Authorization: 'Bearer president-token' })
    expect(after.map((c) => c.url)).toContain('/api/reveal')
  })

  it("shows the server's own reason for a refusal", async () => {
    for (const [status, message] of [
      [400, '공개 시각 형식이 올바르지 않아요'],
      [400, '공개 시각을 다시 확인해 주세요'],
      [403, '대표만 볼 수 있어요'],
    ] as const) {
      fetchMock.mockResolvedValueOnce(reply(status, { message }))
      const failure = await setRevealAt('2027-12-31T18:00:00+09:00').catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ApiError)
      expect((failure as ApiError).status).toBe(status)
      expect(adminErrorMessage(failure)).toBe(message)
    }
    // Nothing changed, so nothing is loaded again.
    expect(calls().every((c) => c.url === '/api/admin/reveal')).toBe(true)
  })

  it('has a message of its own when the server gives none', () => {
    expect(adminErrorMessage(new ApiError(403))).toBe('대표만 바꿀 수 있어요.')
    expect(adminErrorMessage(new ApiError(400))).toBe('공개 시각을 다시 확인해 주세요.')
    expect(adminErrorMessage(new ApiError(0))).toBe('연결이 불안정해요. 잠시 후 다시 시도해 주세요.')
  })
})
