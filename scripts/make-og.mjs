// Draws the link preview image and the app icon from scripts/og-image.html with Playwright's Chromium.
//   npm run og   (node scripts/make-og.mjs)
// Writes public/og.png (1200x630) and public/apple-touch-icon.png (180x180).
// Run on macOS: the text uses the system font Apple SD Gothic Neo.
import { stat } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const html = pathToFileURL(fileURLToPath(new URL('./og-image.html', import.meta.url))).href
const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url))

const shots = [
  { file: 'og.png', query: '', width: 1200, height: 630 },
  { file: 'apple-touch-icon.png', query: '?icon=180', width: 180, height: 180 },
]

const browser = await chromium.launch()
try {
  for (const { file, query, width, height } of shots) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    await page.goto(html + query)
    await page.waitForSelector('body[data-ready="yes"]')
    await page.evaluate(() => document.fonts.ready)
    await page.locator('#stage').screenshot({ path: out(file) })
    await page.close()
    console.log(`public/${file}  ${width}x${height}  ${((await stat(out(file))).size / 1024).toFixed(0)} KB`)
  }
} finally {
  await browser.close()
}
