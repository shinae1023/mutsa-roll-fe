/** The most cards that hang side by side: four 56px cards fit on a 320px wide screen. */
export const MAX_PER_ROW = 4
/** The tree keeps its shape even with few or no cards. */
export const MIN_ROWS = 4

/**
 * Splits the cards into the branches of the tree, top to bottom: 1, 2, 3, then 4 each. Cards never overlap and every
 * one can be tapped, however many there are; the tree just grows taller.
 */
export function treeRows<T>(items: T[]): T[][] {
  const rows: T[][] = []
  for (let start = 0; start < items.length; ) {
    const size = Math.min(rows.length + 1, MAX_PER_ROW)
    rows.push(items.slice(start, start + size))
    start += size
  }
  while (rows.length < MIN_ROWS) rows.push([])
  return rows
}
