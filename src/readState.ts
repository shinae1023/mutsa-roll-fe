import { load, save } from './storage'

/** Which tree a card hangs on: my own, or the one everyone shares. Each keeps its own read cards. */
export type TreeKind = 'personal' | 'public'

/**
 * Where the opened cards of a member are kept on this phone, per tree. The same keys as before read/unread was shown,
 * so cards opened earlier still count as read.
 */
export function readKey(memberId: number, kind: TreeKind): string {
  return kind === 'personal' ? `rp:opened:${memberId}` : `rp:opened-public:${memberId}`
}

/** The ids of the cards this member has opened on this tree (storage.ts already survives a blocked localStorage). */
export function loadRead(memberId: number, kind: TreeKind): Set<string> {
  try {
    const stored = load<unknown>(readKey(memberId, kind))
    return new Set(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

export function saveRead(memberId: number, kind: TreeKind, read: Set<string>): void {
  try {
    save(readKey(memberId, kind), [...read])
  } catch {
    // Read marks are a nicety: without storage they last until the page is left.
  }
}

/** The same set with this card added; the very same set if it was already there, so nothing re-renders for nothing. */
export function markRead(read: Set<string>, id: string): Set<string> {
  return read.has(id) ? read : new Set(read).add(id)
}

/** How many of these cards have not been opened yet. Ids of cards no longer on the tree do not count. */
export function unreadCount(ids: string[], read: Set<string>): number {
  return ids.filter((id) => !read.has(id)).length
}

/**
 * The index of the next card not opened yet, looking from just after `after` (or from the top) and round to the
 * start; null when every card has been read.
 */
export function nextUnread(ids: string[], read: Set<string>, after: number | null = null): number | null {
  const start = after === null ? 0 : after + 1
  for (let step = 0; step < ids.length; step++) {
    const index = (start + step) % ids.length
    if (!read.has(ids[index])) return index
  }
  return null
}
