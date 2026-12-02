import { useCallback, useEffect, useState } from 'react'
import { cachedAnswer, errorMessage, fetchFresh } from './api'
import type { Member } from './types'

export function Badges({ member }: { member: Member }) {
  if (member.president) return <span className="badge president">👑 대표</span>
  if (member.staff) return <span className="badge staff">⭐ 운영진</span>
  return null
}

/**
 * Loads on mount; reload() fetches again and keeps showing the previous data meanwhile. A screen opened again starts
 * from what it showed last time (see cachedAnswer), so switching tabs does not wait for the server.
 */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(() => cachedAnswer(fetcher) ?? null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(
    () =>
      fetchFresh(fetcher).then(
        (result) => {
          setData(result)
          setError(null)
        },
        (failure) => setError(errorMessage(failure)),
      ),
    [fetcher],
  )
  useEffect(() => {
    void reload()
  }, [reload])
  return { data, error, reload }
}

export function Status({ error, loading, retry }: { error: string | null; loading: boolean; retry: () => void }) {
  if (error) {
    return (
      <div className="notice error" role="alert">
        <p>{error}</p>
        <button type="button" className="button" onClick={retry}>
          다시 시도
        </button>
      </div>
    )
  }
  return loading ? <p className="muted center">불러오는 중…</p> : null
}
