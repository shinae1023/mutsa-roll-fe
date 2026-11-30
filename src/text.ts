export const MAX_CONTENT_LENGTH = 500

const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' })

/** User-perceived characters (grapheme clusters), counted the same way as the server: a family emoji is one. */
export function graphemeCount(text: string): number {
  let count = 0
  for (const _ of segmenter.segment(text)) count++
  return count
}

/** True if there is nothing to see: empty, or only whitespace and invisible format characters. */
export function isBlankContent(text: string): boolean {
  return /^[\s\p{Z}\p{Cf}\u001c-\u001f\u0085]*$/u.test(text)
}
