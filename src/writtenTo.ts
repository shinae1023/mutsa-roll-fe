import type { Member, MyPaper } from './types'

/** How many papers I wrote to each recipient, by recipient id. Only recipients I wrote to at least once are in it. */
export function papersByRecipient(mine: readonly MyPaper[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const paper of mine) counts.set(paper.recipient.id, (counts.get(paper.recipient.id) ?? 0) + 1)
  return counts
}

export interface Progress {
  /** People listed. */
  total: number
  /** Of those, the ones I wrote to at least once. */
  written: number
}

/**
 * How far I got among the given people. Papers to someone not listed (myself, a hidden account, someone who left the
 * roster) do not count, so written never exceeds total.
 */
export function progressOf(members: readonly Member[], written: ReadonlyMap<number, number>): Progress {
  return { total: members.length, written: members.filter((m) => written.has(m.id)).length }
}

/** "4명 중 3명에게 썼어요", or "4명 모두에게 썼어요" once nobody is left. */
export function progressText({ total, written }: Progress): string {
  return total > 0 && written === total ? `${total}명 모두에게 썼어요` : `${total}명 중 ${written}명에게 썼어요`
}

/** The mark on a name card: none before the first paper, then "✓ 썼어요", then "✉️ 2통" and up. */
export function writtenMark(count: number | undefined): string | null {
  if (!count) return null
  return count === 1 ? '✓ 썼어요' : `✉️ ${count}통`
}
