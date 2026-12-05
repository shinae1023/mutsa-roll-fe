/**
 * The layout of received letters saved as pictures: pure arithmetic in CSS pixels, so it can be tested without a
 * canvas. letterImageRender.ts draws it.
 */

/** Sizes in CSS pixels; the picture is drawn {@link SCALE} times larger. */
export const IMAGE = {
  width: 360,
  /** Margin around everything on the page. */
  pad: 20,
  /** The title and page number at the top, when there is a title. */
  headerHeight: 64,
  /** The small line at the bottom of every page. */
  footerHeight: 40,
  /** Inside a card, around its text. */
  cardPad: 20,
  /** "To. 이름" and the space under it. */
  toHeight: 30,
  /** The space above "From. 이름" and the line itself. */
  fromHeight: 34,
  lineHeight: 26,
  fontSize: 16,
  /** Between two cards. */
  gap: 16,
} as const

export const SCALE = 2
/**
 * The tallest page, in pixels of the picture. 720 × 8000 is 5.8 million pixels, a third of what iOS Safari allows for
 * one canvas (16.7 million), so even an older iPhone draws it; anything longer goes on another page.
 */
export const MAX_PAGE_PX = 8000

/** The width the text of a card may take. */
export const TEXT_WIDTH = IMAGE.width - 2 * IMAGE.pad - 2 * IMAGE.cardPad

const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' })
const graphemes = (text: string) => Array.from(segmenter.segment(text), (s) => s.segment)

/**
 * Lines of at most maxWidth: a line break in the letter is kept, lines break between words where they can, and a word
 * longer than a whole line (or an unbroken run like "메메메…") is cut between visible characters, never inside an
 * emoji.
 */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    const start = lines.length
    let line = ''
    for (const token of paragraph.match(/\s+|\S+/g) ?? []) {
      if (/^\s/.test(token)) {
        // Spaces where a line was broken are dropped; those the writer put at the start of a line are kept.
        if (line !== '' || lines.length === start) line += token
        continue
      }
      if (measure(line + token) <= maxWidth) {
        line += token
        continue
      }
      if (line.trim() !== '') lines.push(line.trimEnd())
      line = ''
      if (measure(token) <= maxWidth) {
        line = token
        continue
      }
      for (const g of graphemes(token)) {
        if (line !== '' && measure(line + g) > maxWidth) {
          lines.push(line)
          line = g
        } else {
          line += g
        }
      }
    }
    lines.push(line.trimEnd())
  }
  // Empty lines at the end only make the card taller.
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

/** A card, or the part of one that fits on a page: "To." only on its first part, "From." only on its last. */
export interface Piece {
  letter: number
  lines: string[]
  first: boolean
  last: boolean
  height: number
}

export interface Page {
  pieces: Piece[]
  height: number
}

export function pieceHeight(lineCount: number, first: boolean, last: boolean): number {
  return (
    2 * IMAGE.cardPad + (first ? IMAGE.toHeight : 0) + lineCount * IMAGE.lineHeight + (last ? IMAGE.fromHeight : 0)
  )
}

/** Everything on a page but its cards. */
function frameHeight(titled: boolean): number {
  return 2 * IMAGE.pad + (titled ? IMAGE.headerHeight : 0) + IMAGE.footerHeight
}

/**
 * The cards, each given as its wrapped lines, laid out on as few pages as possible, in order: a card goes on the
 * current page if it fits, else starts the next one, and a card taller than a whole page is split over several.
 */
export function layoutPages(letters: string[][], { titled, maxHeight }: { titled: boolean; maxHeight: number }): Page[] {
  const room = maxHeight - frameHeight(titled)
  const pieces: Piece[] = []
  letters.forEach((lines, letter) => {
    let rest = lines
    let first = true
    for (;;) {
      if (pieceHeight(rest.length, first, true) <= room) {
        pieces.push({ letter, lines: rest, first, last: true, height: pieceHeight(rest.length, first, true) })
        return
      }
      const fit = Math.max(1, Math.floor((room - pieceHeight(0, first, false)) / IMAGE.lineHeight))
      pieces.push({ letter, lines: rest.slice(0, fit), first, last: false, height: pieceHeight(fit, first, false) })
      rest = rest.slice(fit)
      first = false
    }
  })

  const pages: Page[] = []
  let current: Piece[] = []
  let used = 0
  const close = () => {
    if (current.length === 0) return
    pages.push({ pieces: current, height: frameHeight(titled) + used })
    current = []
    used = 0
  }
  for (const piece of pieces) {
    const extra = (current.length > 0 ? IMAGE.gap : 0) + piece.height
    if (current.length > 0 && used + extra > room) close()
    used += (current.length > 0 ? IMAGE.gap : 0) + piece.height
    current.push(piece)
  }
  close()
  if (pages.length === 0) pages.push({ pieces: [], height: frameHeight(titled) })
  return pages
}

/** "rollingpaper-김민준-3.png": what the phone may not put in a file name is left out of the name. */
export function imageFileName(name: string, suffix: string | number): string {
  const safe = name.replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 30) || 'me'
  return `rollingpaper-${safe}-${suffix}.png`
}
