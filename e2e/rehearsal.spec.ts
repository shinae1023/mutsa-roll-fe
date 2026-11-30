import { expect, test, type Browser, type Page } from '@playwright/test'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** The backend repository (a separate checkout); BACKEND_DIR overrides it, relative to this frontend's root. */
const ROOT = path.resolve(import.meta.dirname, '..', process.env.BACKEND_DIR ?? '../mutsa-roll')
const API = 'http://localhost:18318'
// The sample roster has all three roles. The president has a part as well (BACKEND), like everyone else.
const MEMBER = { name: '김민준', code: 'SAMPLE-8RAF6YUD' }
const STAFF = { name: '박프론', code: 'SAMPLE-5XMB2QLS' }
const PRESIDENT = { name: '홍대표', code: 'SAMPLE-7KQ2M9XA', part: '백엔드' }

/** 500 visible characters, with no space to break a line at. */
const LONG = '👨‍👩‍👧‍👦🇰🇷' + '메'.repeat(498)

const ROLES = [
  { role: '파트원', who: MEMBER, to: STAFF, stationery: '눈 오는 밤', sender: '익명', content: '파트장님 고마워요 🎄', cards: 7 },
  { role: '파트 운영진', who: STAFF, to: PRESIDENT, stationery: '호랑가시나무', sender: '실명', content: LONG, cards: 61 },
  { role: '대표', who: PRESIDENT, to: MEMBER, stationery: '진저브레드', sender: '실명', content: '메리 크리스마스!\n'.repeat(30), cards: 1 },
]

let server: ChildProcess | undefined
let dir: string

function jar(): string {
  const libs = path.join(ROOT, 'build/libs')
  const name = existsSync(libs) && readdirSync(libs).find((f) => f.endsWith('.jar') && !f.endsWith('-plain.jar'))
  if (!name) throw new Error(`No backend jar in ${libs}: run ./gradlew bootJar in ${ROOT}, or set BACKEND_DIR`)
  return path.join(libs, name)
}

/** Starts the real backend on the rehearsal database with the given reveal instant. */
async function startServer(revealAt: string) {
  server = spawn('java', ['-jar', jar(), '--server.port=18318'], {
    env: {
      ...process.env,
      DB_PATH: path.join(dir, 'db'),
      REVEAL_AT: revealAt,
      JWT_SECRET: 'e2e-only-secret-e2e-only-secret-0123456789',
    },
    stdio: 'ignore',
  })
  await expect
    .poll(() => fetch(`${API}/api/me`).then((r) => r.status, () => 0), { timeout: 60_000 })
    .toBe(401)
}

async function stopServer() {
  const running = server
  server = undefined
  if (!running || running.exitCode !== null) return
  const exited = new Promise((resolve) => running.once('exit', resolve))
  running.kill()
  await exited
}

test.beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'rp-rehearsal-'))
  for (const script of ['src/main/resources/schema.sql', 'roster/members.sample.sql']) {
    execFileSync(
      'java',
      ['-Dloader.main=org.h2.tools.RunScript', '-cp', jar(), 'org.springframework.boot.loader.launch.PropertiesLauncher',
        '-url', `jdbc:h2:file:${path.join(dir, 'db')}`, '-user', 'sa', '-script', script],
      { cwd: ROOT },
    )
  }
})

test.afterEach(async () => {
  await stopServer()
  rmSync(dir, { recursive: true, force: true })
})

/**
 * No sideways scrolling, nothing sticking out sideways, and every control can be brought to a spot where a tap on its
 * middle reaches it (not covered by the tab bar or anything else).
 */
async function checkLayout(page: Page, where: string) {
  const problems = await page.evaluate(() => {
    const found: string[] = []
    const width = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth > width) found.push(`page scrolls sideways`)
    if (window.innerWidth > width + 1) found.push(`viewport widened to ${window.innerWidth}`)
    const dialog = document.querySelector('dialog[open]')
    const scope: ParentNode = dialog ?? document
    for (const el of scope.querySelectorAll<HTMLElement>('button, a, input, textarea')) {
      const name = `${el.tagName} "${el.getAttribute('aria-label') ?? el.textContent ?? ''}"`
      el.scrollIntoView({ block: 'nearest' })
      const box = el.getBoundingClientRect()
      if (box.width < 40 || box.height < 40) found.push(`${name} is too small: ${box.width}x${box.height}`)
      if (box.left < -1 || box.right > width + 1) found.push(`${name} sticks out sideways`)
      // Near the middle but also towards each edge, so a partly covered control counts too.
      for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8]]) {
        const hit = document.elementFromPoint(box.left + box.width * fx, box.top + box.height * fy)
        if (!hit || !(el === hit || el.contains(hit) || hit.closest('label')?.contains(el))) {
          found.push(`${name} is covered at ${fx},${fy}`)
        }
      }
    }
    window.scrollTo(0, 0)
    return found
  })
  expect(problems, where).toEqual([])
}

async function inPhone(browser: Browser, use: object, who: typeof MEMBER, steps: (page: Page) => Promise<void>) {
  const context = await browser.newContext(use)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await checkLayout(page, 'login')
  await page.getByLabel('이름').fill(who.name)
  await page.getByLabel('입장코드').fill(who.code)
  await page.getByRole('button', { name: '입장하기' }).tap()
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await steps(page)
  expect(errors).toEqual([])
  await context.close()
}

/** Cards from others, so that the trees are crowded: written through the API, with long and unbroken text. */
async function fillTree(to: typeof MEMBER, count: number) {
  const login = async (who: typeof MEMBER) =>
    (await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: who.name, entryCode: who.code }),
    }).then((r) => r.json())) as { accessToken: string; member: { id: number } }
  const author = await login(to === PRESIDENT ? MEMBER : PRESIDENT)
  const recipient = await login(to)
  for (let i = 0; i < count; i++) {
    const response = await fetch(`${API}/api/rolling-papers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${author.accessToken}` },
      body: JSON.stringify({
        submissionKey: `fill-${to.code}-${i}`,
        recipientId: recipient.member.id,
        content: 'a'.repeat(500),
        stationery: ['SNOWY_NIGHT', 'HOLLY', 'GINGERBREAD'][i % 3],
        anonymous: true,
      }),
    })
    expect(response.status).toBe(201)
  }
}

test('every role can do the whole flow on a phone', async ({ browser, contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }, info) => {
  const phone = { ...contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }
  const shot = (page: Page, name: string) =>
    page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: !name.startsWith('card') })

  // Before the reveal.
  await startServer(new Date(Date.now() + 3600_000).toISOString())
  for (const { role, who, to, stationery, sender, content } of ROLES) {
    await test.step(`${role}: 1-5 로그인, 상대 선택, 작성, 확인`, () =>
      inPhone(browser, phone, who, async (page) => {
        // Your own card is not listed (the other 김민준 is in a part this one cannot see).
        await expect(page.locator('.name-card').first()).toBeVisible()
        await expect(page.locator('.name-card').filter({ hasText: who.name })).toHaveCount(0)
        if (who !== PRESIDENT) {
          // Once only, first among the 운영진, with the part shown next to the badge.
          const president = page.locator('.name-card').filter({ hasText: PRESIDENT.name })
          await expect(president).toHaveCount(1)
          const group = page.locator('section').filter({ has: page.getByRole('heading', { name: '운영진', exact: true }) })
          await expect(group.locator('.name-card').first()).toContainText(PRESIDENT.name)
          // Only two groups: 운영진 and 아기사자, no group per part.
          // The sample frontend member sees only staff (the president and 박프론); 박프론 also sees 김민준.
          await expect(page.locator('section h2')).toHaveText(who === STAFF ? ['운영진', '아기사자'] : ['운영진'])
          await expect(president).toContainText(PRESIDENT.part)
          await expect(president).toContainText('👑 대표')
        }
        await checkLayout(page, 'people')
        await shot(page, `${role}-1-people`)

        // The sample roster has a second 김민준 in another part; take the frontend one.
        const card = page.locator('.name-card').filter({ hasText: to.name })
        await (to === MEMBER ? card.filter({ hasText: '프론트엔드' }) : card).tap()
        await expect(page.getByRole('heading', { name: new RegExp(`To\\. ${to.name}`) })).toBeVisible()
        if (to === PRESIDENT) {
          await expect(page.getByRole('heading', { name: new RegExp(`To\\. ${to.name}`) })).toContainText(
            `${PRESIDENT.part} 👑 대표`,
          )
        }
        const send = page.getByRole('button', { name: '등록하기' })
        await expect(send).toBeDisabled()
        for (const label of ['눈 오는 밤', '호랑가시나무', '진저브레드']) {
          await expect(page.getByRole('radio', { name: label })).toBeVisible()
        }
        await page.getByRole('radio', { name: stationery }).tap()
        await page.getByRole('radio', { name: sender }).tap()
        await page.getByLabel('내용').fill(content)
        if (content === LONG) {
          await expect(page.getByText('500 / 500자')).toBeVisible()
          await page.getByLabel('내용').fill(content + '!')
          await expect(send).toBeDisabled()
          await page.getByLabel('내용').fill(content)
        }
        await checkLayout(page, 'compose')
        await shot(page, `${role}-2-compose`)
        await send.dblclick()

        await expect(page.getByRole('status')).toHaveText(/보냈어요/)
        const mine = page.locator('.my-papers li')
        await expect(mine).toHaveCount(1)
        await expect(mine.locator('.paper-body')).toHaveText(content, { useInnerText: false })
        await expect(mine).toContainText(`To. ${to.name}`)
        await expect(mine.locator('.tag')).toHaveText(sender)
        await expect(mine).toContainText(stationery)
        if (to === PRESIDENT) {
          await expect(mine.locator('.paper-head')).toContainText(PRESIDENT.part)
          await expect(mine.locator('.paper-head')).toContainText('👑 대표')
        }
        await checkLayout(page, 'mine')
        await shot(page, `${role}-3-mine`)
      }))
  }
  // Each tree already has the one paper written above.
  for (const { who, cards } of ROLES) await fillTree(who, cards - 1)

  for (const { role, who } of ROLES) {
    await test.step(`${role}: 6 공개 전에는 받은 개수도 모름`, () =>
      inPhone(browser, phone, who, async (page) => {
        const asked: string[] = []
        page.on('request', (request) => asked.push(new URL(request.url()).pathname))
        const locked = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/received-papers')
        await page.getByRole('link', { name: '내 트리' }).tap()
        expect((await locked).status()).toBe(403)

        await expect(page.getByRole('status')).toContainText('트리가 열려요')
        await expect(page.getByTestId('christmas-tree')).toBeVisible()
        // Nothing on the tree stands for a card, so the number of papers cannot be counted off it either.
        await expect(page.locator('.hung')).toHaveCount(0)
        await expect(page.getByRole('img', { name: '잠긴 카드' })).toHaveCount(0)
        await expect(page.getByTestId('christmas-tree')).not.toContainText(/\d/)
        // The only numbers are the reveal time and the countdown to it, which ticks every second.
        const left = page.getByLabel('공개까지 남은 시간')
        await expect(left).toHaveText(/^(\d+일 )?\d{2}:\d{2}:\d{2}$/)
        const before = await left.textContent()
        await expect(left).not.toHaveText(before!, { timeout: 3000 })
        await expect(page.getByRole('button', { name: '새로고침' })).toHaveCount(0)
        expect(asked).not.toContain('/api/received-papers/count')
        await checkLayout(page, 'locked tree')
        await shot(page, `${role}-4-locked`)
      }))
  }

  // After the reveal: the same database, with the instant moved into the past.
  await stopServer()
  await startServer(new Date(Date.now() - 1000).toISOString())

  for (const { role, who, cards } of ROLES) {
    const received = ROLES.find((r) => r.to === who)!
    await test.step(`${role}: 7 트리의 카드를 하나씩 열기`, () =>
      inPhone(browser, phone, who, async (page) => {
        await page.getByRole('link', { name: '내 트리' }).tap()
        await expect(page.getByTestId('christmas-tree')).toBeVisible()
        const hung = page.getByTestId('christmas-tree').getByRole('button')
        await expect(hung).toHaveCount(cards)
        await checkLayout(page, 'open tree')
        await shot(page, `${role}-5-tree`)

        const letters: string[] = []
        for (let i = 0; i < cards; i++) {
          await hung.nth(i).tap()
          const dialog = page.getByRole('dialog')
          await expect(dialog).toBeVisible()
          const text = (await dialog.locator('.paper-body').textContent())!
          letters.push(`${(await dialog.locator('.sender').textContent())!}|${text}`)
          const close = dialog.getByRole('button', { name: '닫기' })
          await expect(close).toBeInViewport({ ratio: 1 })
          if (i === 0 || text === received.content) {
            await checkLayout(page, 'card')
            await shot(page, `card-${role}-${i}`)
          }
          await close.tap()
          await expect(dialog).toBeHidden()
          await expect(hung.nth(i)).toHaveAccessibleName(`${i + 1}번째 카드 다시 보기`)
        }
        const from = received.sender === '익명' ? '익명' : received.who.name
        expect(letters).toContain(`From. ${from}|${received.content}`)
      }))
  }
})
