import { IMAGE, layoutPages, MAX_PAGE_PX, SCALE, TEXT_WIDTH, wrapText, type Page } from './letterImage'
import type { Stationery } from './types'

/** One letter as it goes on the picture. */
export interface ImageLetter {
  to: string
  content: string
  from: string
  stationery: Stationery
}

export const IMAGE_FOOTER = '멋쟁이사자처럼 홍익대학교 롤링페이퍼 2026'

const FAMILY =
  'system-ui, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
const font = (size: number, bold = false) => `${bold ? 700 : 400} ${size}px ${FAMILY}`

const GOLD = '#f6c453'

/** The three letter papers, as in styles.css. */
const PAPER: Record<Stationery, { background: string; ink: string }> = {
  SNOWY_NIGHT: { background: '#1d3557', ink: '#f1f6ff' },
  HOLLY: { background: '#fdf3e0', ink: '#1e3b2a' },
  GINGERBREAD: { background: '#8a5a33', ink: '#fff6e9' },
}

/**
 * Draws the letters as PNG pictures: one page if they fit, several otherwise (see {@link layoutPages}). With a title,
 * every page starts with it and its page number. Waits for the fonts first, so Korean text is measured as drawn.
 */
export async function renderLetterImages({ title, letters }: { title?: string; letters: ImageLetter[] }): Promise<Blob[]> {
  await document.fonts?.ready
  const measuring = document.createElement('canvas').getContext('2d')
  if (!measuring) throw new Error('no canvas')
  measuring.font = font(IMAGE.fontSize)
  const wrapped = letters.map((letter) =>
    wrapText(letter.content, TEXT_WIDTH, (text) => measuring.measureText(text).width),
  )
  const pages = layoutPages(wrapped, { titled: title !== undefined, maxHeight: MAX_PAGE_PX / SCALE })
  const blobs: Blob[] = []
  for (const [index, page] of pages.entries()) {
    blobs.push(await drawPage(page, letters, title, index, pages.length))
  }
  return blobs
}

async function drawPage(
  page: Page,
  letters: ImageLetter[],
  title: string | undefined,
  index: number,
  count: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = IMAGE.width * SCALE
  canvas.height = Math.ceil(page.height * SCALE)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.scale(SCALE, SCALE)
  ctx.textBaseline = 'alphabetic'

  // The night sky of the app, with a little snow.
  const sky = ctx.createLinearGradient(0, 0, 0, page.height)
  sky.addColorStop(0, '#0b1d2a')
  sky.addColorStop(Math.min(1, 600 / page.height), '#0f2a22')
  sky.addColorStop(1, '#0f2a22')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, IMAGE.width, page.height)
  snow(ctx, IMAGE.width, page.height)

  let y = IMAGE.pad
  if (title !== undefined) {
    ctx.textAlign = 'center'
    ctx.fillStyle = GOLD
    ctx.font = font(19, true)
    ctx.fillText(fit(ctx, `🎄 ${title}`, IMAGE.width - 2 * IMAGE.pad), IMAGE.width / 2, y + 26)
    if (count > 1) {
      ctx.fillStyle = '#b9cdc2'
      ctx.font = font(13)
      ctx.fillText(`${index + 1} / ${count}`, IMAGE.width / 2, y + 50)
    }
    y += IMAGE.headerHeight
  }

  for (const [i, piece] of page.pieces.entries()) {
    if (i > 0) y += IMAGE.gap
    const letter = letters[piece.letter]
    drawCard(ctx, letter, piece.lines, piece.first, piece.last, IMAGE.pad, y, IMAGE.width - 2 * IMAGE.pad, piece.height)
    y += piece.height
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#b9cdc2'
  ctx.font = font(12)
  ctx.fillText(IMAGE_FOOTER, IMAGE.width / 2, page.height - IMAGE.pad - 12)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  // Gives the memory back at once: iOS counts every canvas still alive against a small total.
  canvas.width = 0
  canvas.height = 0
  if (!blob) throw new Error('canvas too large')
  return blob
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  letter: ImageLetter,
  lines: string[],
  first: boolean,
  last: boolean,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const { background, ink } = PAPER[letter.stationery]
  ctx.save()
  roundRect(ctx, x, y, width, height, 16)
  ctx.fillStyle = background
  ctx.fill()
  ctx.clip()
  pattern(ctx, letter.stationery, x, y, width, height)
  ctx.restore()

  ctx.save()
  roundRect(ctx, x + 1.5, y + 1.5, width - 3, height - 3, 15)
  ctx.lineWidth = 3
  ctx.strokeStyle = GOLD
  ctx.stroke()
  ctx.restore()

  const left = x + IMAGE.cardPad
  let line = y + IMAGE.cardPad
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  if (first) {
    ctx.font = font(IMAGE.fontSize, true)
    ctx.fillText(fit(ctx, letter.to, TEXT_WIDTH), left, line + 18)
    line += IMAGE.toHeight
  }
  ctx.font = font(IMAGE.fontSize)
  for (const text of lines) {
    ctx.fillText(text, left, line + 18)
    line += IMAGE.lineHeight
  }
  if (last) {
    ctx.font = font(IMAGE.fontSize, true)
    ctx.textAlign = 'right'
    ctx.fillText(fit(ctx, letter.from, TEXT_WIDTH), x + width - IMAGE.cardPad, line + 8 + 18)
  }
}

/** The patterns of the letter papers: snow dots, a holly-green band, gingerbread stripes. */
function pattern(ctx: CanvasRenderingContext2D, stationery: Stationery, x: number, y: number, width: number, height: number) {
  if (stationery === 'SNOWY_NIGHT') {
    ctx.fillStyle = '#ffffff'
    for (let dy = 14; dy < height; dy += 38) {
      for (let dx = 12; dx < width; dx += 38) {
        ctx.beginPath()
        ctx.arc(x + dx, y + dy, 0.9, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (stationery === 'HOLLY') {
    ctx.fillStyle = '#1f6b45'
    ctx.fillRect(x, y, width, 8)
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.lineWidth = 8
    for (let d = -height; d < width; d += 16) {
      ctx.beginPath()
      ctx.moveTo(x + d, y + height)
      ctx.lineTo(x + d + height, y)
      ctx.stroke()
    }
  }
}

/** Snowflakes in the same places every time, so the same letters make the same picture. */
function snow(ctx: CanvasRenderingContext2D, width: number, height: number) {
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
  const flakes = Math.round((width * height) / 1800)
  for (let i = 0; i < flakes; i++) {
    ctx.beginPath()
    ctx.arc(random() * width, random() * height, 0.6 + random() * 1.4, 0, Math.PI * 2)
    ctx.fill()
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

/** A one-line label cut short with … if it is wider than the card (a very long name). */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text
  const chars = Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text), (s) => s.segment)
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > width) chars.pop()
  return `${chars.join('')}…`
}

export type Delivery = 'shared' | 'downloaded' | 'cancelled' | 'needs-tap'

/** A phone (or tablet), where the share sheet is the way to put a picture in the photo album. */
function isPhone(): boolean {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  return coarse || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
}

/**
 * Hands the pictures over: on a phone through the share sheet, where iOS offers "이미지 저장" to the photo album;
 * elsewhere, or where files cannot be shared, as downloads. 'needs-tap' means the browser wants a fresh tap before it
 * opens the share sheet (making the pictures took too long): ask for one and call this again.
 */
export async function deliverImages(files: File[], title: string): Promise<Delivery> {
  if (isPhone() && typeof navigator.canShare === 'function' && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title })
      return 'shared'
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      if (name === 'AbortError') return 'cancelled'
      if (name === 'NotAllowedError') return 'needs-tap'
      // Anything else: a download still works.
    }
  }
  for (const [i, file] of files.entries()) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, 400))
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.style.display = 'none'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return 'downloaded'
}
