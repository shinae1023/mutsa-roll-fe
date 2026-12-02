import { load, remove, save } from './storage'
import type { Member, MyPaper, ReceivedCard, WrittenPaper } from './types'

export interface Session {
  accessToken: string
  refreshToken: string
  member: Member
  /** A 아기사자 still on the code they were given must choose their own before using the app. */
  mustChangeCode?: boolean
}

export const SESSION_KEY = 'rp:session'
const TIMEOUT_MS = 15_000

/** status 0 means that no answer arrived at all. reason is the server's own Korean message, when it gave one. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason?: string,
  ) {
    super(`API error ${status}`)
  }
}

export const getSession = () => load<Session>(SESSION_KEY)

let onSessionEnd = () => {}
export function setSessionEndHandler(handler: () => void): void {
  onSessionEnd = handler
}

export function clearSession(): void {
  forgetAnswers()
  remove(SESSION_KEY)
  onSessionEnd()
}

/**
 * The last answer of each loader (getRecipients, getMyPapers, ...), so that going back to a tab shows it at once while
 * a fresh copy loads. Kept in memory only, and only for the session that fetched it.
 */
const answers = new Map<() => Promise<unknown>, unknown>()
const inFlight = new Map<() => Promise<unknown>, Promise<unknown>>()
let generation = 0

export function cachedAnswer<T>(fetcher: () => Promise<T>): T | undefined {
  return answers.get(fetcher) as T | undefined
}

/** Fetches anew and remembers the answer; screens asking at the same time share one request. */
export function fetchFresh<T>(fetcher: () => Promise<T>): Promise<T> {
  const pending = inFlight.get(fetcher) as Promise<T> | undefined
  if (pending) return pending
  const asked = generation
  const request = fetcher()
    .then((answer) => {
      // A logout or another login meanwhile: this answer belongs to nobody now.
      if (asked === generation) answers.set(fetcher, answer)
      return answer
    })
    .finally(() => {
      if (inFlight.get(fetcher) === request) inFlight.delete(fetcher)
    })
  inFlight.set(fetcher, request)
  return request
}

export function forgetAnswers(): void {
  generation++
  answers.clear()
  inFlight.clear()
}

async function send(path: string, init: { body?: unknown; token?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = {}
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  if (init.token) headers.Authorization = `Bearer ${init.token}`
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    return await fetch(path, {
      method: init.body === undefined ? 'GET' : 'POST',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: abort.signal,
      cache: 'no-store',
    })
  } catch {
    throw new ApiError(0)
  } finally {
    clearTimeout(timer)
  }
}

/** The body of a refusal, if it is JSON; null otherwise. */
async function errorBody(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await response.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** The server's message for people, if any: Spring puts it in message (or reason/detail); English defaults are left out. */
function reasonOf(body: Record<string, unknown> | null): string | undefined {
  for (const key of ['message', 'reason', 'detail']) {
    const value = body?.[key]
    if (typeof value === 'string' && /[가-힣]/.test(value)) return value
  }
  return undefined
}

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) throw new ApiError(response.status, reasonOf(await errorBody(response)))
  try {
    return (await response.json()) as T
  } catch {
    // The connection dropped in the middle of the answer.
    throw new ApiError(0)
  }
}

export async function login(name: string, entryCode: string): Promise<Session> {
  const session = await json<Session>(await send('/api/auth/login', { body: { name, entryCode } }))
  forgetAnswers()
  save(SESSION_KEY, session)
  return session
}

let refreshing: Promise<string> | null = null

/** Gets a new access token; requests that expire together share one refresh. */
function refreshAccessToken(session: Session): Promise<string> {
  refreshing ??= (async () => {
    const response = await send('/api/auth/refresh', { body: { refreshToken: session.refreshToken } })
    if (response.status === 401) {
      clearSession()
      throw new ApiError(401)
    }
    const { accessToken } = await json<{ accessToken: string }>(response)
    // Do not bring back a session that was logged out or replaced meanwhile.
    if (getSession()?.refreshToken !== session.refreshToken) throw new ApiError(401)
    save(SESSION_KEY, { ...session, accessToken })
    return accessToken
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

/** An authenticated call as the logged-in member, renewing an expired access token once. */
async function call<T>(path: string, body?: unknown): Promise<T> {
  const session = getSession()
  if (!session) {
    onSessionEnd()
    throw new ApiError(401)
  }
  let response = await send(path, { body, token: session.accessToken })
  if (response.status === 401) {
    const token = await refreshAccessToken(session)
    response = await send(path, { body, token })
    if (response.status === 401) clearSession()
  }
  return json<T>(response)
}

/**
 * A 아기사자 replaces the given code with their own. The answer is a whole new session (the old tokens stop
 * working), stored in place of the old one.
 */
export async function changeCode(newCode: string): Promise<Session> {
  const session = await call<Session>('/api/auth/change-code', { newCode })
  forgetAnswers()
  save(SESSION_KEY, session)
  return session
}

export interface WriteRequest {
  submissionKey: string
  recipientId: number
  content: string
  stationery: string
  anonymous: boolean
}

export const getRecipients = () => call<Member[]>('/api/recipients')
export async function writePaper(request: WriteRequest): Promise<WrittenPaper> {
  const written = await call<WrittenPaper>('/api/rolling-papers', request)
  // The list of my papers is out of date now; load it right away for the screen that comes next.
  answers.delete(getMyPapers)
  void fetchFresh(getMyPapers).catch(() => {})
  return written
}
export const getMyPapers = () => call<MyPaper[]>('/api/rolling-papers/mine')

/** When the cards open, and the server's clock now, so the countdown is right even on a phone whose clock is off. */
export const getReveal = () => call<{ revealAt: string; now: string }>('/api/reveal')

/** Before the reveal the recipient learns nothing about their tree, not even how many papers it holds. */
export type Tree = { revealed: true; cards: ReceivedCard[] } | { revealed: false }

/** The server alone decides whether the reveal instant has passed: it answers 403 until then. */
export async function getTree(): Promise<Tree> {
  try {
    return { revealed: true, cards: await call<ReceivedCard[]>('/api/received-papers') }
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 403) throw error
    return { revealed: false }
  }
}

export function errorMessage(error: unknown): string {
  const status = error instanceof ApiError ? error.status : -1
  switch (status) {
    case 0:
      return '연결이 불안정해요. 잠시 후 다시 시도해 주세요.'
    case 400:
      return '입력한 내용을 확인해 주세요.'
    case 401:
      return '다시 로그인해 주세요.'
    case 403:
      return '이 사람에게는 쓸 수 없어요.'
    case 404:
      return '받는 사람을 찾을 수 없어요.'
    case 409:
      return '작성이 마감되었어요.'
    case 429:
      return (error as ApiError).reason ?? '시도가 너무 많아요. 잠시 후 다시 해 주세요.'
    default:
      return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.'
  }
}
