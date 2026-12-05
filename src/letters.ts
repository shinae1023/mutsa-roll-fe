import type { MyPaper, MyPublicLetter, PublicCard } from './types'

/** How a letter hung on the public tree is labelled wherever it shows, in place of "To. 누구". */
export const ON_PUBLIC_TREE = '🌲 공용 트리에 건 편지'

/** The sender line: the name, or 익명 when the writer chose to stay anonymous. */
export const fromLabel = (senderName?: string) => `From. ${senderName ?? '익명'}`

/** What a card on the public tree says about itself: whom it was for and who wrote it. */
export function publicCardLabels(card: PublicCard): { to: string; from: string; shared: boolean } {
  const shared = card.kind === 'SHARED'
  return {
    to: shared ? `To. ${card.recipientName ?? ''}` : ON_PUBLIC_TREE,
    from: fromLabel(card.senderName),
    shared,
  }
}

/** One of my letters: a paper to a member, or a letter hung on the public tree. */
export type MyLetter = ({ kind: 'paper' } & MyPaper) | ({ kind: 'all' } & MyPublicLetter)

/** Both kinds in one list, newest first; letters written at the same instant keep the server's order. */
export function mergeMyLetters(papers: MyPaper[], letters: MyPublicLetter[]): MyLetter[] {
  const all: MyLetter[] = [
    ...papers.map((paper) => ({ kind: 'paper' as const, ...paper })),
    ...letters.map((letter) => ({ kind: 'all' as const, ...letter })),
  ]
  return all
    .map((letter, index) => ({ letter, index, time: Date.parse(letter.createdAt) }))
    .sort((a, b) => b.time - a.time || a.index - b.index)
    .map(({ letter }) => letter)
}
