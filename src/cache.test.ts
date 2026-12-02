import { afterEach, describe, expect, it, vi } from 'vitest'
import { cachedAnswer, clearSession, fetchFresh, forgetAnswers } from './api'

afterEach(() => forgetAnswers())

describe('remembered answers for tab switching', () => {
  it('remembers the last answer and shares one request between screens asking at once', async () => {
    const fetcher = vi.fn(async () => ['홍대표'])
    expect(cachedAnswer(fetcher)).toBeUndefined()
    const [a, b] = await Promise.all([fetchFresh(fetcher), fetchFresh(fetcher)])
    expect(a).toBe(b)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(cachedAnswer(fetcher)).toEqual(['홍대표'])
    await fetchFresh(fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('forgets everything on logout, also an answer still on its way', async () => {
    let finish: (value: string[]) => void = () => {}
    const slow = () => new Promise<string[]>((resolve) => (finish = resolve))
    const fast = vi.fn(async () => ['내 편지'])
    await fetchFresh(fast)
    const pending = fetchFresh(slow)
    clearSession()
    finish(['남의 트리'])
    await pending
    expect(cachedAnswer(fast)).toBeUndefined()
    expect(cachedAnswer(slow)).toBeUndefined()
  })
})
