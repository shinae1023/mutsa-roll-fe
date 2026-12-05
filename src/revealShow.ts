import { load, save } from './storage'
import type { TreeKind } from './readState'

/**
 * The little show when a tree opens: the lights come on, then the cards drop onto the branches one by one. It plays
 * when this screen saw the tree locked and then open (the reveal happened while watching), or the first time this
 * member sees the open tree on this phone; any later visit shows the tree straight away.
 */
export function shouldPlayRevealShow({ sawLocked, seenBefore }: { sawLocked: boolean; seenBefore: boolean }): boolean {
  return sawLocked || !seenBefore
}

export function revealShowKey(memberId: number, kind: TreeKind): string {
  return `rp:reveal-shown:${kind}:${memberId}`
}

export function seenRevealShow(memberId: number, kind: TreeKind): boolean {
  try {
    return load<boolean>(revealShowKey(memberId, kind)) === true
  } catch {
    return false
  }
}

export function rememberRevealShow(memberId: number, kind: TreeKind): void {
  try {
    save(revealShowKey(memberId, kind), true)
  } catch {
    // Without storage it may play again next time; nothing worse.
  }
}

/** When the lights are fully on and the first card starts to drop, in ms from the start of the show. */
export const LIGHTS_MS = 700
/** How long one card takes to drop and swing into place. */
export const DROP_MS = 600
/** The whole show is over by then, however many cards there are. */
export const SHOW_MS = 3000
/** The gap between two cards when there are few of them; many cards share the time left instead. */
export const MAX_STEP_MS = 180

/**
 * The delay of each card's drop, in ms from the start of the show: one after another, the first after the lights,
 * and the last one landing by {@link SHOW_MS} even on a tree with a hundred cards.
 */
export function cardDelays(count: number): number[] {
  if (count <= 0) return []
  const window = SHOW_MS - LIGHTS_MS - DROP_MS
  const step = count === 1 ? 0 : Math.min(MAX_STEP_MS, window / (count - 1))
  return Array.from({ length: count }, (_, i) => Math.round(LIGHTS_MS + i * step))
}
