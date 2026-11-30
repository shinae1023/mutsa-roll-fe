import { writePaper } from './api'
import { load, remove, removeByPrefix, save } from './storage'
import type { Stationery, WrittenPaper } from './types'

/**
 * A paper being written. Its submission key is made with it and stays until the server confirms success, so that a
 * double tap or a resend (even after the page was reloaded) creates one paper only.
 */
export interface Draft {
  submissionKey: string
  content: string
  stationery: Stationery | null
  /** null until chosen: there is deliberately no default. */
  anonymous: boolean | null
}

const PREFIX = 'rp:draft:'
const storageKey = (authorId: number, recipientId: number) => `${PREFIX}${authorId}:${recipientId}`

/** crypto.randomUUID() exists only on HTTPS and localhost; getRandomValues() also works over plain HTTP. */
export function newSubmissionKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function loadDraft(authorId: number, recipientId: number): Draft {
  return (
    load<Draft>(storageKey(authorId, recipientId)) ?? {
      submissionKey: newSubmissionKey(),
      content: '',
      // 눈 오는 밤 is picked to start with; the writer can still choose another.
      stationery: 'SNOWY_NIGHT',
      anonymous: null,
    }
  )
}

export function saveDraft(authorId: number, recipientId: number, draft: Draft): void {
  save(storageKey(authorId, recipientId), draft)
}

/** Set after a successful send, for the confirmation on the next screen. */
export const sentNotice = { pending: false }

export const clearAllDrafts = () => removeByPrefix(PREFIX)

export type SubmitResult =
  | { sent: true }
  /** An earlier attempt had arrived after all, with different text: what is on screen now is not registered. */
  | { sent: false; draft: Draft }

export async function submitDraft(
  authorId: number,
  recipientId: number,
  draft: Draft & { stationery: Stationery; anonymous: boolean },
): Promise<SubmitResult> {
  // Stored before sending, so that the key survives whatever happens to this page.
  saveDraft(authorId, recipientId, draft)
  const paper: WrittenPaper = await writePaper({ recipientId, ...draft })
  const same =
    paper.content === draft.content && paper.stationery === draft.stationery && paper.anonymous === draft.anonymous
  if (same) {
    remove(storageKey(authorId, recipientId))
    return { sent: true }
  }
  const renewed: Draft = { ...draft, submissionKey: newSubmissionKey() }
  saveDraft(authorId, recipientId, renewed)
  return { sent: false, draft: renewed }
}
