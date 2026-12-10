import { load, remove, save } from './storage'
import type { Member, MyPaper, MyPublicLetter, PublicCard, PublicLetter, ReceivedCard, WrittenPaper } from './types'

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
/** Bumped when an answer goes out of date, so that a request already on its way does not bring the old one back. */
const versions = new Map<() => Promise<unknown>, number>()
let generation = 0

export function cachedAnswer<T>(fetcher: () => Promise<T>): T | undefined {
  return answers.get(fetcher) as T | undefined
}

/** Fetches anew and remembers the answer; screens asking at the same time share one request. */
export function fetchFresh<T>(fetcher: () => Promise<T>): Promise<T> {
  const pending = inFlight.get(fetcher) as Promise<T> | undefined
  if (pending) return pending
  const asked = generation
  const version = versions.get(fetcher)
  const request = fetcher()
    .then((answer) => {
      // A logout or another login meanwhile: this answer belongs to nobody now.
      if (asked === generation && version === versions.get(fetcher)) answers.set(fetcher, answer)
      return answer
    })
    .finally(() => {
      if (inFlight.get(fetcher) === request) inFlight.delete(fetcher)
    })
  inFlight.set(fetcher, request)
  return request
}

/**
 * After a change on the server: forgets these answers, also any still on their way, and loads them again right away
 * for the screen that comes next.
 */
export function refreshAnswers(...fetchers: (() => Promise<unknown>)[]): void {
  for (const fetcher of fetchers) {
    answers.delete(fetcher)
    inFlight.delete(fetcher)
    versions.set(fetcher, (versions.get(fetcher) ?? 0) + 1)
    void fetchFresh(fetcher).catch(() => {})
  }
}

/**
 * After writing a letter: shows it at the top of the remembered list right away, then loads the list again in the
 * background, so the screen that comes next does not wait for the server. Without a remembered list, loads it anew.
 */
function addToAnswer<T extends { id: string }>(fetcher: () => Promise<T[]>, item: T | undefined): void {
  const list = answers.get(fetcher) as T[] | undefined
  if (!list || !item) {
    refreshAnswers(fetcher)
    return
  }
  inFlight.delete(fetcher)
  versions.set(fetcher, (versions.get(fetcher) ?? 0) + 1)
  answers.set(fetcher, [item, ...list.filter((old) => old.id !== item.id)])
  void fetchFresh(fetcher).catch(() => {})
}

/** Puts an answer the server just gave in place of the remembered one, also over a request still on its way. */
function replaceAnswer<T>(fetcher: () => Promise<T>, answer: T): void {
  inFlight.delete(fetcher)
  versions.set(fetcher, (versions.get(fetcher) ?? 0) + 1)
  answers.set(fetcher, answer)
}

export function forgetAnswers(): void {
  generation++
  answers.clear()
  inFlight.clear()
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

async function send(path: string, init: { body?: unknown; token?: string; method?: Method } = {}): Promise<Response> {
  const headers: Record<string, string> = {}
  // A FormData body (a photo) sets its own multipart type.
  const form = init.body instanceof FormData
  if (init.body !== undefined && !form) headers['Content-Type'] = 'application/json'
  if (init.token) headers.Authorization = `Bearer ${init.token}`
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    return await fetch(path, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers,
      body: init.body === undefined ? undefined : form ? (init.body as FormData) : JSON.stringify(init.body),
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
  // 204: done, with nothing to tell.
  if (response.status === 204) return undefined as T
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
async function call<T>(path: string, body?: unknown, method?: Method): Promise<T> {
  const session = getSession()
  if (!session) {
    onSessionEnd()
    throw new ApiError(401)
  }
  let response = await send(path, { body, method, token: session.accessToken })
  if (response.status === 401) {
    const token = await refreshAccessToken(session)
    response = await send(path, { body, method, token })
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
  const recipient = cachedAnswer(getRecipients)?.find((m) => m.id === written.recipientId)
  const { recipientId: _, ...paper } = written
  addToAnswer(getMyPapers, recipient && { ...paper, recipient, createdAt: new Date().toISOString() })
  return written
}
export const getMyPapers = () => call<MyPaper[]>('/api/rolling-papers/mine')

export type PublicLetterRequest = Omit<WriteRequest, 'recipientId'>

/** A letter to everyone, hung on the public tree; same rules (and the same submission key idea) as a paper. */
export async function writePublicLetter(request: PublicLetterRequest): Promise<PublicLetter> {
  const written = await call<PublicLetter>('/api/public-letters', request)
  addToAnswer(getMyPublicLetters, { ...written, createdAt: new Date().toISOString() })
  return written
}
export const getMyPublicLetters = () => call<MyPublicLetter[]>('/api/public-letters/mine')

/**
 * When the cards open, and the server's clock now, so the countdown is right even on a phone whose clock is off.
 * receivedAt is the phone's clock when the answer arrived: the two together give how far the phone is off, even for
 * an answer remembered from earlier.
 */
export const getReveal = async () => ({
  ...(await call<{ revealAt: string; now: string }>('/api/reveal')),
  receivedAt: Date.now(),
})

/** The reveal time as the president sees it: what it is now, the default it falls back to, and the server's clock. */
export interface RevealSetting {
  revealAt: string
  defaultRevealAt: string
  /** Whether the president changed it, so that it differs from the default. */
  overridden: boolean
  now: string
}

/** The president only; anybody else is refused (403). */
export const getRevealSetting = () => call<RevealSetting>('/api/admin/reveal')

/** After the reveal time changed: everything that depends on it is loaded again, for the screens that come next. */
function revealChanged(setting: RevealSetting): RevealSetting {
  replaceAnswer(getRevealSetting, setting)
  refreshAnswers(getReveal, getTree, getPublicTree)
  return setting
}

/** A new reveal instant, with its offset (e.g. "2026-12-17T18:00:00+09:00"). One already past opens the trees at once. */
export async function setRevealAt(revealAt: string): Promise<RevealSetting> {
  return revealChanged(await call<RevealSetting>('/api/admin/reveal', { revealAt }, 'PUT'))
}

/** Back to the default reveal time. */
export async function resetRevealAt(): Promise<RevealSetting> {
  return revealChanged(await call<RevealSetting>('/api/admin/reveal', undefined, 'DELETE'))
}

/** The server explains its refusals of a reveal time itself (bad format, too far ahead, not the president). */
export function adminErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.reason) return error.reason
  if (error instanceof ApiError && error.status === 403) return '대표만 바꿀 수 있어요.'
  if (error instanceof ApiError && error.status === 400) return '공개 시각을 다시 확인해 주세요.'
  return errorMessage(error)
}

/** Before the reveal the recipient learns nothing about their tree, not even how many papers it holds. */
export type Tree<Card = ReceivedCard> = { revealed: true; cards: Card[] } | { revealed: false }

/** The server alone decides whether the reveal instant has passed: it answers 403 until then. */
async function treeCards<Card>(path: string): Promise<Tree<Card>> {
  try {
    return { revealed: true, cards: await call<Card[]>(path) }
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 403) throw error
    return { revealed: false }
  }
}

export const getTree = () => treeCards<ReceivedCard>('/api/received-papers')
/** The tree everyone shares: letters to everyone and papers their recipients shared. Locked like the others. */
export const getPublicTree = () => treeCards<PublicCard>('/api/public-tree')

/** Hangs a received paper on the public tree as well, or takes it off again. */
export async function setCardShared(id: string, shared: boolean): Promise<void> {
  await call<void>(`/api/received-papers/${encodeURIComponent(id)}/share`, undefined, shared ? 'PUT' : 'DELETE')
  refreshAnswers(getTree, getPublicTree)
}

/** Sharing has its own reasons for a refusal: too early (403), or not a paper of mine (404). */
export function shareErrorMessage(error: unknown): string {
  const status = error instanceof ApiError ? error.status : -1
  if (status === 403) return '트리가 열린 뒤에 공유할 수 있어요.'
  if (status === 404) return '이 카드를 찾을 수 없어요.'
  return errorMessage(error)
}

/** A photo a member added to an open memory of the year-end report (종무식). */
export interface AddedPhoto {
  id: string
  /** The memory's slug, as in report/content.ts. */
  event: string
  caption: string | null
  uploaderName: string
  /** Whether I may delete it: I added it, or I am the president. */
  deletable: boolean
}

export const getAddedPhotos = () => call<AddedPhoto[]>('/api/report/photos')

/** The picture itself: served without a token, by its random ID, so an <img> shows it. */
export const addedPhotoUrl = (id: string) => `/api/report/photos/${encodeURIComponent(id)}/image`

export async function addPhoto(event: string, photo: Blob): Promise<AddedPhoto> {
  const form = new FormData()
  form.append('event', event)
  form.append('file', photo, 'photo.jpg')
  return call<AddedPhoto>('/api/report/photos', form)
}

export const deletePhoto = (id: string) => call<void>(`/api/report/photos/${encodeURIComponent(id)}`, undefined, 'DELETE')

/** The server explains its refusals itself (too many photos, not a photo, not mine). */
export function photoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.reason) return error.reason
  if (error instanceof ApiError && error.status === 413) return '사진이 너무 커요.'
  if (error instanceof ApiError && error.status === 403) return '내가 올린 사진만 지울 수 있어요.'
  if (error instanceof ApiError && error.status === 404) return '이미 지워진 사진이에요.'
  return errorMessage(error)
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
