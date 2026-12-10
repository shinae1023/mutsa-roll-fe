import { expect, test, type Browser, type Page } from '@playwright/test'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { formatRevealAt } from '../src/countdown'
import { formatKst, fromKstInputs, publicLetterHint, toKstInputs } from '../src/reveal'

/** The backend repository (a separate checkout); BACKEND_DIR overrides it, relative to this frontend's root. */
const ROOT = path.resolve(import.meta.dirname, '..', process.env.BACKEND_DIR ?? '../mutsa-roll')
const API = 'http://localhost:18318'
// The sample roster has all three roles. The president has a part as well (BACKEND), like everyone else.
// The 아기사자 starts with the code they were given and replaces it with their own on the first login; from then on
// MEMBER.code is the new one. Every test seeds its own fresh database, so the phones never see each other's codes.
const GIVEN_CODE = 'SAMPLE-8RAF6YUD'
const NEW_CODE = '271828'
const MEMBER = { name: '김민준', code: GIVEN_CODE }
const LOGIN_HINT = '아기사자는 받은 입장코드로 처음 들어온 뒤 나만의 6자리 숫자 코드로 바꿔요'
const STAFF = { name: '박프론', code: 'SAMPLE-5XMB2QLS' }
const PRESIDENT = { name: '홍대표', code: 'SAMPLE-7KQ2M9XA', part: '백엔드' }

/** The three tabs, short enough to sit side by side on the narrowest phone. */
const TABS = ['편지 쓰기', '내가 쓴 편지', '트리']
/** A letter to everyone, written anonymously by the 아기사자 before the reveal. */
const TO_ALL = { content: '모두 메리 크리스마스! 한 해 동안 고마웠어요 ⛄', stationery: '눈 오는 밤' }

/** The big countdown of the waiting screen: days, hours, minutes and seconds in boxes of their own. */
const COUNTDOWN = /^\d+일\d{2}시간\d{2}분\d{2}초$/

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
/** The tree tab, then my tree or the shared one from the switch at its top. */
async function openTree(page: Page, which: '내 트리' | '공용 트리') {
  await page.locator('nav.tabs').getByRole('link', { name: '트리', exact: true }).tap()
  const choice = page.getByRole('navigation', { name: '트리 고르기' }).getByRole('link', { name: which, exact: true })
  await choice.tap()
  await expect(choice).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('nav.tabs').getByRole('link', { name: '트리', exact: true })).toHaveAttribute('aria-current', 'page')
}

async function checkLayout(page: Page, where: string) {
  await settle(page)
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

/** Waits for animations that end (the reveal show, a dialog opening) to be over; endless ones like twinkling go on. */
async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => {})),
    ),
  )
}

/** What the share sheet was handed, as the phone's navigator.share would get it. */
type Shared = { name: string; type: string; size: number; width: number; height: number }[]

/**
 * Stands in for the share sheet: navigator.share records the files it is handed (and their size as pictures). With
 * share false, the phone cannot share files, so the pictures are downloaded instead.
 */
async function fakeShare(page: Page, share: boolean) {
  await page.evaluate((share) => {
    const w = window as unknown as { shared: Shared[] }
    w.shared = []
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: share ? () => true : undefined })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: share
        ? async ({ files }: { files: File[] }) => {
            const found: Shared = []
            for (const file of files) {
              const bitmap = await createImageBitmap(file)
              found.push({ name: file.name, type: file.type, size: file.size, width: bitmap.width, height: bitmap.height })
            }
            w.shared.push(found)
          }
        : undefined,
    })
  }, share)
}

const sharedFiles = (page: Page) => page.evaluate(() => (window as unknown as { shared: Shared[] }).shared)

/** The year-end report, which arrives over the app on a member's first login on a phone. */
const REPORT = '2026 멋사 연말 보고서'
const REPORT_ARRIVED = '📮 2026 멋사 연말 보고서가 도착했어요'

/** Tests about other things put the report off, as anyone may ("나중에 볼게요"); it does not come back on its own. */
async function skipReport(page: Page) {
  const report = page.getByRole('dialog', { name: REPORT })
  await expect(report.getByRole('heading', { name: REPORT_ARRIVED })).toBeVisible()
  await report.getByRole('button', { name: '나중에 볼게요' }).tap()
  await expect(report).toHaveCount(0)
}

async function fillLogin(page: Page, name: string, code: string) {
  await page.getByLabel('이름').fill(name)
  await page.getByLabel('입장코드').fill(code)
  await page.getByRole('button', { name: '입장하기' }).tap()
}

/** Logs in on a fresh phone; staff, the president and a 아기사자 who already has their own code go straight in. */
async function inPhone(browser: Browser, use: object, who: typeof MEMBER, steps: (page: Page) => Promise<void>) {
  const phone = await openPhone(browser, use, who)
  await steps(phone.page)
  await phone.close()
}

/** A phone that stays logged in until close(), for watching one phone while another changes something. */
async function openPhone(browser: Browser, use: object, who: typeof MEMBER) {
  const context = await browser.newContext(use)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByText(LOGIN_HINT)).toBeVisible()
  await checkLayout(page, 'login')
  await fillLogin(page, who.name, who.code)
  await skipReport(page)
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '입장코드 바꾸기' })).toHaveCount(0)
  return {
    page,
    close: async () => {
      expect(errors).toEqual([])
      await context.close()
    },
  }
}

/** First login of the 아기사자 with the given code: they cannot get into the app before choosing their own. */
async function changeGivenCode(browser: Browser, use: object, shot: (page: Page, name: string) => Promise<unknown>) {
  const context = await browser.newContext(use)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByText(LOGIN_HINT)).toBeVisible()
  await fillLogin(page, MEMBER.name, GIVEN_CODE)

  const heading = page.getByRole('heading', { name: '입장코드 바꾸기' })
  await expect(heading).toBeVisible()
  await expect(page.getByText('처음 오셨네요! 앞으로 로그인할 때 쓸 6자리 숫자 코드를 정해 주세요. (첫 자리는 0 불가)')).toBeVisible()
  await expect(page.getByText('코드를 잊어버리면 운영진에게 말해 주세요.')).toBeVisible()
  // No way around it: no tabs, and a reload or a typed address still lands here.
  await expect(page.getByRole('link', { name: '편지 쓰기' })).toHaveCount(0)
  await page.goto('/#/people')
  await page.reload()
  await expect(heading).toBeVisible()
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toHaveCount(0)

  const code = page.getByLabel('새 코드', { exact: true })
  const repeat = page.getByLabel('새 코드 확인')
  const change = page.getByRole('button', { name: '이 코드로 바꾸기' })
  for (const input of [code, repeat]) {
    await expect(input).toHaveAttribute('inputmode', 'numeric')
    await expect(input).toHaveAttribute('autocomplete', 'new-password')
    await expect(input).toHaveAttribute('maxlength', '6')
  }
  await expect(change).toBeDisabled()

  await code.fill('012345')
  await repeat.fill('012345')
  await expect(page.getByText('첫 자리는 0이 될 수 없어요.')).toBeVisible()
  await expect(change).toBeDisabled()
  await code.fill('12345')
  await expect(page.getByText('6자리 숫자로 정해 주세요.')).toBeVisible()
  await expect(change).toBeDisabled()

  await code.fill(NEW_CODE)
  await repeat.fill('271829')
  await expect(page.getByText('두 코드가 서로 달라요. 같은 코드를 한 번 더 입력해 주세요.')).toBeVisible()
  await expect(change).toBeDisabled()
  await checkLayout(page, 'change code with errors')
  await shot(page, '아기사자-0-change-code-errors')

  await repeat.fill(NEW_CODE)
  await expect(page.locator('.field-error:not(:empty)')).toHaveCount(0)
  await expect(change).toBeEnabled()
  await checkLayout(page, 'change code')
  await shot(page, '아기사자-0-change-code')
  await change.tap()

  // Only now, in the app, does the year-end report arrive.
  await skipReport(page)
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText(/입장코드를 바꿨어요/)
  await checkLayout(page, 'code changed')
  await shot(page, '아기사자-0-code-changed')
  MEMBER.code = NEW_CODE

  // The given code no longer works: the usual error, nothing about codes to change.
  await page.getByRole('button', { name: '로그아웃' }).tap()
  await fillLogin(page, MEMBER.name, GIVEN_CODE)
  await expect(page.getByRole('alert')).toHaveText('이름 또는 입장코드가 올바르지 않아요.')
  await expect(heading).toHaveCount(0)
  // Guessing is stopped: after 5 wrong codes for one name, even the right code waits. (이디자 is not used elsewhere.)
  for (let i = 0; i < 5; i++) {
    await fillLogin(page, '이디자', `10000${i}`)
    await expect(page.getByRole('alert')).toHaveText('이름 또는 입장코드가 올바르지 않아요.')
  }
  await fillLogin(page, '이디자', 'SAMPLE-9TNV4CJE')
  await expect(page.getByRole('alert')).toHaveText('입장코드를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.')
  await checkLayout(page, 'login locked')
  // The new one goes straight in, even after a reload.
  await fillLogin(page, MEMBER.name, NEW_CODE)
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await expect(heading).toHaveCount(0)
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
  const revealAt = new Date(Date.now() + 3600_000)
  await startServer(revealAt.toISOString())
  MEMBER.code = GIVEN_CODE
  await test.step('아기사자: 0 받은 코드로 처음 로그인, 나만의 코드로 바꾸기', () => changeGivenCode(browser, phone, shot))
  for (const { role, who, to, stationery, sender, content } of ROLES) {
    await test.step(`${role}: 1-5 로그인, 상대 선택, 작성, 확인`, () =>
      inPhone(browser, phone, who, async (page) => {
        // Everyone else of every part is listed, but not yourself: 7 people in the sample roster, minus you.
        await expect(page.locator('.name-card')).toHaveCount(6)
        const sameName = page.locator('.name-card').filter({ hasText: who.name })
        if (who === MEMBER) {
          // The other 김민준, of the backend part, is someone else and is listed.
          await expect(sameName).toHaveCount(1)
          await expect(sameName).toContainText('백엔드')
        } else {
          await expect(sameName).toHaveCount(0)
        }
        // Parts do not matter any more: 이디자 (기획/디자인) is there for everyone.
        await expect(page.locator('.name-card').filter({ hasText: '이디자' })).toHaveCount(1)
        if (who !== PRESIDENT) {
          // Once only, first among the 운영진, with the part shown next to the badge.
          const president = page.locator('.name-card').filter({ hasText: PRESIDENT.name })
          await expect(president).toHaveCount(1)
          const group = page.locator('section').filter({ has: page.getByRole('heading', { name: '운영진', exact: true }) })
          await expect(group.locator('.name-card').first()).toContainText(PRESIDENT.name)
          // Only two groups: 운영진 and 아기사자, no group per part.
          await expect(page.locator('section h2')).toHaveText(['운영진', '아기사자'])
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
  await test.step('아기사자: 공용 트리에 익명 편지 걸기, 공용 트리는 공개 전 잠김', () =>
    inPhone(browser, phone, MEMBER, async (page) => {
      // Set apart above the 운영진, and not one of the name cards.
      const toAll = page.getByRole('link', { name: /공용 트리에 걸기/ })
      await expect(toAll).toBeVisible()
      const allBox = (await toAll.boundingBox())!
      const staffBox = (await page.getByRole('heading', { name: '운영진', exact: true }).boundingBox())!
      expect(allBox.y).toBeLessThan(staffBox.y)
      await expect(page.locator('.name-card')).toHaveCount(6)
      await toAll.tap()

      await expect(page.getByRole('heading', { name: '🌲 공용 트리에 걸기' })).toBeVisible()
      // The reveal time the server has, in Korean time: "12월 17일 (목) 오후 6시".
      await expect(page.getByText(publicLetterHint(revealAt))).toBeVisible()
      await expect(page.getByRole('radio', { name: TO_ALL.stationery })).toBeChecked()
      const send = page.getByRole('button', { name: '등록하기' })
      await expect(send).toBeDisabled()
      await page.getByRole('radio', { name: '익명' }).tap()
      await page.getByLabel('내용').fill(TO_ALL.content)
      await expect(page.getByText(/^\d+ \/ 500자$/)).toBeVisible()
      await checkLayout(page, 'compose to everyone')
      await shot(page, '아기사자-공용트리-1-compose')
      await send.dblclick()

      // In the same list as the paper to 박프론, newest first.
      await expect(page.getByRole('status')).toHaveText(/보냈어요/)
      const mine = page.locator('.my-papers li')
      await expect(mine).toHaveCount(2)
      await expect(mine.first()).toContainText('🌲 공용 트리에 건 편지')
      await expect(mine.first().locator('.paper-body')).toHaveText(TO_ALL.content)
      await expect(mine.first().locator('.tag')).toHaveText('익명')
      await expect(mine.nth(1)).toContainText(`To. ${STAFF.name}`)
      await checkLayout(page, 'mine with a letter to everyone')
      await shot(page, '아기사자-공용트리-2-mine')

      // The public tree is locked like any other: the countdown and no cards.
      const locked = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/public-tree')
      await openTree(page, '공용 트리')
      expect((await locked).status()).toBe(403)
      await expect(page.getByRole('heading', { name: '공용 트리' })).toBeVisible()
      await expect(page.getByRole('status')).toContainText('트리가 열려요')
      await expect(page.getByLabel('공개까지 남은 시간')).toHaveText(COUNTDOWN)
      await expect(page.getByTestId('snowfall')).toBeVisible()
      await expect(page.getByTestId('christmas-tree')).toBeVisible()
      await expect(page.locator('.hung')).toHaveCount(0)
      await expect(page.getByTestId('christmas-tree')).not.toContainText(/\d/)
      await checkLayout(page, 'locked public tree')
      await shot(page, '아기사자-공용트리-3-public-locked')
    }))

  // Each tree already has the one paper written above.
  for (const { who, cards } of ROLES) await fillTree(who, cards - 1)

  for (const { role, who } of ROLES) {
    await test.step(`${role}: 6 공개 전에는 받은 개수도 모름`, () =>
      inPhone(browser, phone, who, async (page) => {
        const asked: string[] = []
        page.on('request', (request) => asked.push(new URL(request.url()).pathname))
        await expect(page.locator('nav.tabs a')).toHaveText(TABS.map((label) => new RegExp(`${label}$`)))
        const locked = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/received-papers')
        await openTree(page, '내 트리')
        expect((await locked).status()).toBe(403)

        await expect(page.getByRole('status')).toContainText('트리가 열려요')
        await expect(page.getByTestId('christmas-tree')).toBeVisible()
        // Nothing on the tree stands for a card, so the number of papers cannot be counted off it either.
        await expect(page.locator('.hung')).toHaveCount(0)
        await expect(page.getByRole('img', { name: '잠긴 카드' })).toHaveCount(0)
        await expect(page.getByTestId('christmas-tree')).not.toContainText(/\d/)
        // The only numbers are the reveal time and the countdown to it, which ticks every second.
        const left = page.getByLabel('공개까지 남은 시간')
        await expect(left).toHaveText(COUNTDOWN)
        // Snow falls over the waiting screen; the tree's lights are off until the reveal.
        await expect(page.getByTestId('snowfall')).toBeVisible()
        await expect(page.getByTestId('christmas-tree')).toHaveClass(/lights-off/)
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
        await openTree(page, '내 트리')
        await expect(page.getByTestId('christmas-tree')).toBeVisible()
        // The first look at the open tree on this phone: the lights come on and the cards drop in, with a message.
        const opened = page.getByText('🎄 트리가 열렸어요!')
        await expect(opened).toBeVisible()
        const hung = page.getByTestId('christmas-tree').getByRole('button')
        await expect(hung).toHaveCount(cards)
        // Nothing read yet: every card wears its ribbon, and they are counted above the tree.
        const unread = page.getByTestId('unread-count')
        await expect(unread).toHaveText(`안 읽은 카드 ${cards}장`)
        await expect(hung.locator('.new-ribbon')).toHaveCount(cards)
        await checkLayout(page, 'open tree')
        await shot(page, `${role}-5-tree`)
        await expect(opened).toHaveCount(0, { timeout: 10_000 })

        const dialog = page.getByRole('dialog')
        const nextUnread = page.getByRole('button', { name: '안 읽은 카드부터 열기' })
        const left = (n: number) => (n > 0 ? `안 읽은 카드 ${n}장` : '모든 카드를 읽었어요 ✨')
        const letters: string[] = []
        for (let i = 0; i < cards; i++) {
          await hung.nth(i).tap()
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
          if (i > 0) continue

          // Opened: one fewer unread, and its ribbon is gone; also after a reload, which does not play the show again.
          await expect(unread).toHaveText(left(cards - 1))
          await expect(hung.nth(0).locator('.new-ribbon')).toHaveCount(0)
          await expect(hung.locator('.new-ribbon')).toHaveCount(cards - 1)
          await page.reload()
          await expect(hung).toHaveCount(cards)
          await expect(page.locator('.reveal-message')).toHaveCount(0)
          await expect(unread).toHaveText(left(cards - 1))
          await expect(hung.nth(0).locator('.new-ribbon')).toHaveCount(0)
          await expect(hung.nth(0)).toHaveAccessibleName('1번째 카드 다시 보기')
          if (cards === 1) {
            await expect(nextUnread).toHaveCount(0)
            continue
          }
          // The next card not read yet opens without looking for it.
          await nextUnread.tap()
          await expect(dialog).toBeVisible()
          await dialog.getByRole('button', { name: '닫기' }).tap()
          await expect(dialog).toBeHidden()
          await expect(hung.nth(1)).toHaveAccessibleName('2번째 카드 다시 보기')
          await expect(unread).toHaveText(left(cards - 2))
        }
        await expect(unread).toHaveText('모든 카드를 읽었어요 ✨')
        await expect(hung.locator('.new-ribbon')).toHaveCount(0)
        await expect(nextUnread).toHaveCount(0)
        const from = received.sender === '익명' ? '익명' : received.who.name
        expect(letters).toContain(`From. ${from}|${received.content}`)

        const saveAll = page.getByRole('button', { name: '받은 편지 모두 이미지로 저장' })
        const saveAllNote = page.locator('.save-all').getByRole('status')
        if (who === MEMBER) {
          // One card as a picture, through the share sheet ("이미지 저장" on an iPhone puts it in the photo album).
          await fakeShare(page, true)
          await hung.nth(0).tap()
          await dialog.getByRole('button', { name: '이미지로 저장' }).tap()
          await expect(dialog.getByRole('status')).toHaveText('이미지를 내보냈어요 📸')
          await checkLayout(page, 'card saved as a picture')
          await shot(page, `card-${role}-saved`)
          const [one] = await sharedFiles(page)
          expect(one).toHaveLength(1)
          expect(one[0]).toMatchObject({ name: `rollingpaper-${MEMBER.name}-card1.png`, type: 'image/png', width: 720 })
          expect(one[0].size).toBeGreaterThan(5000)
          await dialog.getByRole('button', { name: '닫기' }).tap()
          await expect(dialog).toBeHidden()

          // All of them at once, downloaded where files cannot be shared.
          await fakeShare(page, false)
          const download = page.waitForEvent('download')
          await saveAll.tap()
          const file = await download
          // WebKit hands the name over decomposed (macOS style); the same name once composed again.
          expect(file.suggestedFilename().normalize('NFC')).toBe(`rollingpaper-${MEMBER.name}-1.png`)
          expect(statSync(await file.path()).size).toBeGreaterThan(5000)
          // Kept with the screenshots, to look at the picture itself.
          await file.saveAs(info.outputPath(`${role}-saved-letters.png`))
          await expect(saveAllNote).toContainText('이미지를 저장했어요')
          await checkLayout(page, 'all saved as pictures')
          await shot(page, `${role}-6-saved`)
        }
        if (who === STAFF) {
          // 61 long letters are too tall for one picture an iPhone can draw: several pages, in order.
          await fakeShare(page, true)
          await saveAll.tap()
          await expect(saveAllNote).toContainText('이미지를 내보냈어요', { timeout: 60_000 })
          const [pages] = await sharedFiles(page)
          expect(pages.length).toBeGreaterThan(1)
          pages.forEach((picture, i) => {
            expect(picture).toMatchObject({ name: `rollingpaper-${STAFF.name}-${i + 1}.png`, type: 'image/png', width: 720 })
            expect(picture.height).toBeLessThanOrEqual(8000)
            expect(picture.width * picture.height).toBeLessThan(16_777_216)
          })
          await checkLayout(page, 'all saved as several pictures')
        }
      }))
  }

  // The president received a single paper: the long one from the part staff, under their real name.
  const shared = ROLES.find((r) => r.to === PRESIDENT)!
  await test.step('대표: 8 받은 카드를 공용 트리에 공유', () =>
    inPhone(browser, phone, PRESIDENT, async (page) => {
      await openTree(page, '내 트리')
      await page.getByTestId('christmas-tree').getByRole('button').first().tap()
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('.paper-body')).toHaveText(shared.content, { useInnerText: false })
      await expect(dialog).toContainText('공유하면 모든 사람이 공용 트리에서 볼 수 있어요. 보낸 사람 표시는 그대로예요(익명은 익명).')
      await dialog.getByRole('button', { name: '공용 트리에 공유하기' }).tap()
      await expect(dialog.getByRole('button', { name: '공유 취소' })).toBeVisible()
      await expect(dialog).toContainText('공용 트리에 걸려 있어요')
      await expect(dialog.getByRole('button', { name: '닫기' })).toBeInViewport({ ratio: 1 })
      await checkLayout(page, 'card shared')
      await shot(page, 'card-대표-shared')
      await dialog.getByRole('button', { name: '닫기' }).tap()
      // Opened again, it still says shared.
      await page.getByTestId('christmas-tree').getByRole('button').first().tap()
      await expect(dialog.getByRole('button', { name: '공유 취소' })).toBeVisible()
    }))

  /** The cards of the public tree, each as "To|label|From|letter". */
  async function publicCards(page: Page, count: number) {
    await openTree(page, '공용 트리')
    await expect(page.getByRole('heading', { name: '공용 트리' })).toBeVisible()
    const hung = page.getByTestId('christmas-tree').getByRole('button')
    await expect(hung).toHaveCount(count)
    await expect(page.locator('.count')).toContainText(`${count}장`)
    await checkLayout(page, 'public tree')
    const found: string[] = []
    for (let i = 0; i < count; i++) {
      await hung.nth(i).tap()
      const dialog = page.getByRole('dialog', { name: '공용 트리 카드' })
      await expect(dialog).toBeVisible()
      // Nothing to share or unshare here: only whose card it is can do that, on their own tree.
      await expect(dialog.getByRole('button')).toHaveText(['닫기'])
      await checkLayout(page, 'public card')
      const label = (await dialog.locator('.shared-label').count()) ? await dialog.locator('.shared-label').textContent() : ''
      found.push(
        [
          await dialog.locator('.recipient > span').first().textContent(),
          label,
          await dialog.locator('.sender').textContent(),
          await dialog.locator('.paper-body').textContent(),
        ].join('|'),
      )
      await dialog.getByRole('button', { name: '닫기' }).tap()
      await expect(dialog).toBeHidden()
    }
    return found
  }
  const letterCard = `🌲 공용 트리에 건 편지||From. 익명|${TO_ALL.content}`
  const sharedFrom = shared.sender === '익명' ? '익명' : shared.who.name
  const sharedCard = `To. ${PRESIDENT.name}|공유된 편지|From. ${sharedFrom}|${shared.content}`

  // Everyone sees it, not only the two people involved.
  await test.step('파트원: 9 공용 트리에서 직접 건 편지와 공유된 편지 보기', () =>
    inPhone(browser, phone, MEMBER, async (page) => {
      const found = await publicCards(page, 2)
      expect(found.sort()).toEqual([letterCard, sharedCard].sort())
      await shot(page, '파트원-public-tree')
    }))

  await test.step('대표: 10 공유 취소하면 공용 트리에서 빠짐', () =>
    inPhone(browser, phone, PRESIDENT, async (page) => {
      await openTree(page, '내 트리')
      await page.getByTestId('christmas-tree').getByRole('button').first().tap()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: '공유 취소' }).tap()
      await expect(dialog.getByRole('button', { name: '공용 트리에 공유하기' })).toBeVisible()
      await dialog.getByRole('button', { name: '닫기' }).tap()
      expect(await publicCards(page, 1)).toEqual([letterCard])
    }))
})

/** What everyone gets from GET /api/reveal, as an instant; asked as the given member (it needs a login). */
async function revealNow(token: string): Promise<number> {
  const response = await fetch(`${API}/api/reveal`, { headers: { Authorization: `Bearer ${token}` } })
  expect(response.status).toBe(200)
  return Date.parse(((await response.json()) as { revealAt: string }).revealAt)
}

/** A phone that has been away and comes back to the page, as when its owner switches back to the browser. */
const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

test('the president moves the reveal time, and everyone follows without reloading', async ({ browser, contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }, info) => {
  const phone = { ...contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }
  const shot = (page: Page, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
  const minute = 60_000
  // REVEAL_AT, the default, in three hours; the new time two days ahead at 19:30 in Korea; and one just past.
  const defaultAt = Math.ceil((Date.now() + 3 * 3600_000) / minute) * minute
  const newInputs = { date: toKstInputs(Date.now() + 2 * 86_400_000).date, time: '19:30' }
  const newAt = Date.parse(fromKstInputs(newInputs.date, newInputs.time)!)
  const pastInputs = toKstInputs(Math.floor((Date.now() - 5 * minute) / minute) * minute)
  const tooFar = toKstInputs(Date.now() + 100 * 86_400_000)

  // The usual way of setting the reveal time: REVEAL_AT when the server starts. The president's change overrides it.
  await startServer(new Date(defaultAt).toISOString())

  // Staff, but not the president: no link, the address leads to the first tab, and the server refuses as well.
  const staff = await openPhone(browser, phone, STAFF)
  const s = staff.page
  await expect(s.getByRole('link', { name: /관리/ })).toHaveCount(0)
  await s.goto('/#/admin')
  await expect(s).toHaveURL(/#\/people$/)
  await expect(s.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await expect(s.getByRole('heading', { name: /트리 공개 시각/ })).toHaveCount(0)
  const staffLogin = (await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: STAFF.name, entryCode: STAFF.code }),
  }).then((r) => r.json())) as { accessToken: string }
  const refused = await fetch(`${API}/api/admin/reveal`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffLogin.accessToken}` },
    body: JSON.stringify({ revealAt: new Date(Date.now() - minute).toISOString() }),
  })
  expect(refused.status).toBe(403)
  await openTree(s, '내 트리')
  const staffCountdown = s.getByRole('status').filter({ hasText: '트리가 열려요' })
  await expect(staffCountdown).toContainText(`${formatRevealAt(new Date(defaultAt))}에 트리가 열려요`)

  const president = await openPhone(browser, phone, PRESIDENT)
  const p = president.page
  await test.step('대표: 관리 화면에서 지금 공개 시각 확인', async () => {
    const admin = p.getByRole('link', { name: '⚙️ 관리' })
    await expect(admin).toBeVisible()
    await checkLayout(p, 'people with the admin link')
    await admin.tap()
    await expect(p.getByRole('heading', { name: '⚙️ 트리 공개 시각' })).toBeVisible()
    await expect(p).toHaveURL(/#\/admin$/)
    // Not one of the tabs: the tab bar stays, with none of them current.
    await expect(p.locator('nav.tabs a')).toHaveCount(TABS.length)
    await expect(p.locator('nav.tabs a[aria-current]')).toHaveCount(0)
    const current = p.getByRole('region', { name: '지금 공개 시각' })
    await expect(current).toContainText(formatKst(defaultAt))
    await expect(current).toContainText('기본값')
    await expect(current).not.toContainText('변경됨')
    await expect(current.getByLabel('공개까지 남은 시간')).toHaveText(/^\d{2}:\d{2}:\d{2}$/)
    await expect(p.getByLabel('날짜', { exact: true })).toHaveValue(toKstInputs(defaultAt).date)
    await expect(p.getByLabel('시각', { exact: true })).toHaveValue(toKstInputs(defaultAt).time)
    await expect(p.getByRole('button', { name: '저장' })).toBeDisabled()
    await expect(p.getByRole('button', { name: '기본값으로 되돌리기' })).toHaveCount(0)
    await checkLayout(p, 'admin')
    await shot(p, '대표-admin-1-default')
  })

  const dialog = p.getByRole('dialog', { name: '공개 시각 변경 확인' })
  /** Types a time, saves, and checks what the confirmation says before agreeing to it. */
  async function change(inputs: { date: string; time: string }, says: string) {
    await p.getByLabel('날짜', { exact: true }).fill(inputs.date)
    await p.getByLabel('시각', { exact: true }).fill(inputs.time)
    await p.getByRole('button', { name: '저장' }).tap()
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(says)
    await dialog.getByRole('button', { name: '바꾸기' }).tap()
    await expect(dialog).toBeHidden()
  }

  await test.step('대표: 너무 먼 시각은 서버가 거절', async () => {
    await change(tooFar, '바꿀까요?')
    await expect(p.getByRole('alert')).toHaveText('공개 시각을 다시 확인해 주세요')
    expect(await revealNow(staffLogin.accessToken)).toBe(defaultAt)
    await checkLayout(p, 'admin refused')
  })

  await test.step('대표: 새 공개 시각 저장, 다른 사람의 카운트다운도 따라감', async () => {
    await p.getByLabel('날짜', { exact: true }).fill(newInputs.date)
    await p.getByLabel('시각', { exact: true }).fill(newInputs.time)
    await p.getByRole('button', { name: '저장' }).tap()
    await expect(dialog).toContainText(`공개 시각을 ${formatKst(newAt)}으로 바꿀까요?`)
    await checkLayout(p, 'admin confirm')
    await shot(p, '대표-admin-2-confirm')
    // Cancelling changes nothing.
    await dialog.getByRole('button', { name: '취소' }).tap()
    await expect(dialog).toBeHidden()
    expect(await revealNow(staffLogin.accessToken)).toBe(defaultAt)

    await change(newInputs, `공개 시각을 ${formatKst(newAt)}으로 바꿀까요?`)
    const current = p.getByRole('region', { name: '지금 공개 시각' })
    await expect(current).toContainText(formatKst(newAt))
    await expect(current).toContainText(`변경됨 · 기본값: ${formatKst(defaultAt)}`)
    await expect(current.getByLabel('공개까지 남은 시간')).toHaveText(/^\d+일 \d{2}:\d{2}:\d{2}$/)
    await expect(p.getByRole('alert')).toHaveCount(0)
    await expect(p.getByRole('button', { name: '기본값으로 되돌리기' })).toBeVisible()
    await checkLayout(p, 'admin changed')
    await shot(p, '대표-admin-3-changed')
    expect(await revealNow(staffLogin.accessToken)).toBe(newAt)

    // The president's own tree shows the new time at once.
    await openTree(p, '내 트리')
    await expect(p.getByRole('status').filter({ hasText: '트리가 열려요' })).toContainText(
      `${formatRevealAt(new Date(newAt))}에 트리가 열려요`,
    )
    // Another phone, left on its locked tree, follows without a reload.
    await comeBack(s)
    await expect(staffCountdown).toContainText(`${formatRevealAt(new Date(newAt))}에 트리가 열려요`)
    await shot(s, '박프론-admin-moved-countdown')
  })

  await test.step('대표: 지난 시각으로 바꾸면 바로 열림', async () => {
    await p.getByRole('link', { name: '⚙️ 관리' }).tap()
    await change(pastInputs, '지금 바로 트리가 열리고 편지 쓰기가 마감돼요.')
    await expect(p.getByRole('region', { name: '지금 공개 시각' })).toContainText('이미 공개됐어요')
    await shot(p, '대표-admin-4-open')
    await comeBack(s)
    await expect(s.locator('.count')).toHaveText('받은 롤링페이퍼가 없어요')
  })

  await test.step('대표: 다시 미래로 바꾸면 트리가 다시 잠김', async () => {
    await change(newInputs, '열려 있던 트리가 다시 잠기고 편지를 다시 쓸 수 있어요.')
    await expect(p.getByRole('region', { name: '지금 공개 시각' })).toContainText(formatKst(newAt))
    await openTree(s, '공용 트리')
    await expect(s.getByRole('status').filter({ hasText: '트리가 열려요' })).toContainText(
      `${formatRevealAt(new Date(newAt))}에 트리가 열려요`,
    )
  })

  await test.step('대표: 기본값으로 되돌리기', async () => {
    await p.getByRole('button', { name: '기본값으로 되돌리기' }).tap()
    await expect(dialog).toContainText(`기본값(${formatKst(defaultAt)})으로 되돌릴까요?`)
    await checkLayout(p, 'admin reset confirm')
    await dialog.getByRole('button', { name: '되돌리기' }).tap()
    await expect(dialog).toBeHidden()
    const current = p.getByRole('region', { name: '지금 공개 시각' })
    await expect(current).toContainText(formatKst(defaultAt))
    await expect(current).toContainText('기본값')
    await expect(current).not.toContainText('변경됨')
    await expect(p.getByRole('button', { name: '기본값으로 되돌리기' })).toHaveCount(0)
    await expect(p.getByLabel('시각', { exact: true })).toHaveValue(toKstInputs(defaultAt).time)
    await checkLayout(p, 'admin back to default')
    expect(await revealNow(staffLogin.accessToken)).toBe(defaultAt)
  })

  await president.close()
  await staff.close()
})

test('a phone left on the locked tree opens it by itself at the reveal, with the show', async ({ browser, contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }, info) => {
  const phone = { ...contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }
  const shot = (page: Page, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) })
  await startServer(new Date(Date.now() + 3600_000).toISOString())
  // Three papers for 박프론, written while writing is still open.
  await fillTree(STAFF, 3)

  const staff = await openPhone(browser, phone, STAFF)
  const s = staff.page
  await openTree(s, '내 트리')
  const left = s.getByLabel('공개까지 남은 시간')
  await expect(left).toHaveText(COUNTDOWN)
  await expect(s.getByTestId('snowfall')).toBeVisible()
  await expect(s.getByTestId('christmas-tree')).toHaveClass(/lights-off/)
  await checkLayout(s, 'waiting screen')
  await shot(s, '박프론-waiting')

  // The president moves the reveal to a few seconds from now, as on the admin page.
  const president = (await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: PRESIDENT.name, entryCode: PRESIDENT.code }),
  }).then((r) => r.json())) as { accessToken: string }
  const at = Math.ceil((Date.now() + 7000) / 1000) * 1000
  const moved = await fetch(`${API}/api/admin/reveal`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${president.accessToken}` },
    body: JSON.stringify({ revealAt: new Date(at).toISOString() }),
  })
  expect(moved.status).toBe(200)

  // At zero the server still says locked for a few seconds (as when a phone is a little ahead or the network slow):
  // the phone keeps asking, much more often than its usual poll, and opens as soon as the server does.
  await s.route('**/api/received-papers', (route) =>
    Date.now() < at + 3000 ? route.fulfill({ status: 403, body: '{}' }) : route.continue(),
  )
  // The phone notices the new time (the countdown asks again every minute, or when the phone comes back to the page).
  await s.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true))
  await comeBack(s)
  await expect(left).toHaveText(/^0일00시간00분0\d초$/)
  await shot(s, '박프론-seconds-left')

  const opened = s.getByText('🎄 트리가 열렸어요!')
  await expect(opened).toBeVisible({ timeout: 15_000 })
  const openedAfter = Date.now() - at
  expect(openedAfter).toBeGreaterThanOrEqual(3000)
  expect(openedAfter).toBeLessThan(9000)
  const hung = s.getByTestId('christmas-tree').getByRole('button')
  await expect(hung).toHaveCount(3)
  await expect(s.getByTestId('christmas-tree')).toHaveClass(/lights-turning-on/)
  await expect(s.getByTestId('snowfall')).toHaveCount(0)
  await expect(s.getByTestId('unread-count')).toHaveText('안 읽은 카드 3장')
  await shot(s, '박프론-reveal-show')
  // Not reloaded: the same page all along.
  expect(await s.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true)
  await checkLayout(s, 'tree just opened')
  await expect(opened).toHaveCount(0, { timeout: 10_000 })
  await expect(s.getByTestId('christmas-tree')).toHaveClass(/lights-on/)
  await shot(s, '박프론-opened')

  // Seen once: coming back later shows the tree straight away.
  await s.reload()
  await expect(hung).toHaveCount(3)
  await expect(s.locator('.reveal-message')).toHaveCount(0)
  await expect(s.getByTestId('christmas-tree')).toHaveClass(/lights-on/)
  await staff.close()
})

test('the year-end report arrives once after the first login, plays through, and comes back from the top bar', async ({ browser, contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }, info) => {
  const phone = { ...contextOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL, locale }
  const shot = (page: Page, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) })
  // Before the reveal: the last button leads to writing.
  await startServer(new Date(Date.now() + 3600_000).toISOString())

  const context = await browser.newContext(phone)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  // The real roster has a test account; like the 편지 쓰기 tab, the credits leave it out.
  await page.route('**/api/recipients', async (route) => {
    const response = await route.fetch()
    const members = (await response.json()) as object[]
    await route.fulfill({ response, json: [...members, { id: 999, name: '테스트', part: 'FRONTEND', staff: false, president: false }] })
  })

  const report = page.getByRole('dialog', { name: REPORT })
  const arrived = report.getByRole('heading', { name: REPORT_ARRIVED })
  const text = report.getByTestId('story-text')
  // The story on screen, with the index of its slide (no progress bars are shown).
  const slides = report.getByTestId('story')
  const memories = report.getByRole('heading', { name: '추억', exact: true })

  await test.step('도착: 입장코드를 바꾼 뒤에야 봉투가 도착', async () => {
    await page.goto('/')
    await fillLogin(page, MEMBER.name, GIVEN_CODE)
    await expect(page.getByRole('heading', { name: '입장코드 바꾸기' })).toBeVisible()
    await expect(report).toHaveCount(0)
    await page.getByLabel('새 코드', { exact: true }).fill(NEW_CODE)
    await page.getByLabel('새 코드 확인').fill(NEW_CODE)
    await page.getByRole('button', { name: '이 코드로 바꾸기' }).tap()

    await expect(arrived).toBeVisible()
    await expect(report.getByRole('button', { name: '나중에 볼게요' })).toBeVisible()
    await checkLayout(page, 'report arrival')
    await shot(page, 'report-1-arrival')
  })

  await test.step('오프닝: 숫자 슬라이드를 탭으로 넘기기', async () => {
    await report.getByRole('button', { name: '확인하기' }).tap()
    await expect(text).toHaveText('올해 우리는')
    await expect(slides).toHaveAttribute('data-count', '5')
    // No bar-like progress strip at the top any more.
    await expect(report.locator('.rp-bars, .rp-bar')).toHaveCount(0)
    await report.getByRole('button', { name: '다음 장면' }).tap()
    await expect(text).toHaveText('29명의 아기사자가 들어왔고')
    await expect(slides).toHaveAttribute('data-current', '1')
    await report.getByRole('button', { name: '다음 장면' }).tap()
    await expect(text).toHaveText('19번 모였고')
    await report.getByRole('button', { name: '이전 장면' }).tap()
    await expect(text).toHaveText('29명의 아기사자가 들어왔고')
    await report.getByRole('button', { name: '다음 장면' }).tap()
    await expect(text).toHaveText('19번 모였고')
    await report.getByRole('button', { name: '다음 장면' }).tap()
    await expect(text).toHaveText('커밋 5,727개를 남겼어요')
    // Counted up from 0 to the real number.
    await expect(report.locator('.rp-big')).toHaveText('5,727')
    await checkLayout(page, 'report opening')
    await shot(page, 'report-2-opening')
    // Tap on (or let it move on by itself) to the memories.
    for (let i = 0; i < 8 && !(await memories.isVisible()); i++) {
      await report.getByRole('button', { name: '다음 장면' }).tap({ timeout: 4000 }).catch(() => {})
    }
    await expect(memories).toBeVisible()
  })

  const titles = ['아기사자 OT', 'MT', '애거돈', '중앙해커톤', '신촌톤', '킥오프', '신촌연합 데모데이', '종무식']
  const dates = [
    '2026년 3월 10일',
    '2026년 3월 13일',
    '2026년 7월 23일',
    '2026년 8월 25일',
    '2026년 8월 29일',
    '2026년 10월 31일',
    '2026년 11월 21일',
    '2026년 12월 17일',
  ]
  const closingCard = (action: '사진 올리기' | '추억 보기') => report.getByRole('button', { name: `종무식, ${dates.at(-1)} ${action}` })
  const addNote = report.locator('.rp-add-note')

  await test.step('추억 목록: 여덟 행사, 순서대로, 마지막 종무식은 다 같이 채우는 빈 칸', async () => {
    await expect(report.locator('.rp-card')).toHaveCount(titles.length)
    await expect(report.locator('.rp-card-title')).toHaveText(titles)
    await expect(report.locator('.rp-card-date')).toHaveText(dates)
    for (const [i, title] of titles.slice(0, -1).entries()) {
      await expect(report.getByRole('button', { name: `${title}, ${dates[i]} 추억 보기` })).toBeVisible()
    }
    await expect(closingCard('사진 올리기')).toContainText('멋사의 마지막을 기록해보세요')
    await expect(addNote).toHaveText('모두가 함께 채우는 마지막 추억이에요')
    // Only 종무식 takes photos: the other memories keep their own.
    await expect(report.getByRole('button', { name: '📸 사진 올리기' })).toHaveCount(1)
    await expect(report.getByRole('img', { name: '아기사자 OT 사진 1' })).toBeVisible()
    // The title of the card in view rises in letter by letter.
    await expect(report.locator('.rp-card').first()).toHaveClass(/is-in/)
    await settle(page)
    await shot(page, 'report-3-memories')
    await checkLayout(page, 'report memories')
    // Scrolled to the end: the last card's title has risen in as well.
    await expect(report.locator('.rp-card').last()).toHaveClass(/is-in/)
  })

  await test.step('추억 재생: 다음/이전, 닫기 (진행 막대 없음)', async () => {
    await report.getByRole('button', { name: `MT, ${dates[1]} 추억 보기` }).tap()
    const player = report.getByRole('region', { name: 'MT 추억' })
    await expect(player).toBeVisible()
    await expect(memories).toHaveCount(0)
    await expect(slides).toHaveAttribute('data-current', '0')
    expect(Number(await slides.getAttribute('data-count'))).toBeGreaterThan(4)
    await expect(text).toHaveText('MT, 2026년 3월 13일. 밤새 웃고 떠들던 첫 여행')
    await player.getByRole('button', { name: '다음 장면' }).tap()
    await expect(slides).toHaveAttribute('data-current', '1')
    await expect(text).toHaveText('도착하자마자 다 같이 저녁 한 끼 🍚')
    await expect(player.getByRole('img', { name: /^MT 사진 \d$/ }).first()).toBeVisible()
    // Arrow keys on a computer.
    await page.keyboard.press('ArrowRight')
    await expect(slides).toHaveAttribute('data-current', '2')
    await player.getByRole('button', { name: '이전 장면' }).tap()
    await expect(slides).toHaveAttribute('data-current', '1')
    await checkLayout(page, 'report player')
    await shot(page, 'report-4-player')
    await player.getByRole('button', { name: '추억 닫기' }).tap()
    await expect(player).toHaveCount(0)
    await expect(memories).toBeVisible()
    await expect(report.locator('.rp-card')).toHaveCount(titles.length)
  })

  await test.step('종무식: 누구나 사진을 올리고, 내가 올린 사진은 지울 수 있음', async () => {
    const picker = report.getByLabel('종무식 사진 고르기')
    const photos = ['public/report/ot/1.jpg', 'public/report/mt/2.jpg'].map((p) => path.resolve(p))
    await picker.setInputFiles(photos)
    await expect(addNote).toHaveText('지금까지 2장이 모였어요', { timeout: 20_000 })
    await expect(closingCard('추억 보기')).toBeVisible()
    await expect(report.getByRole('img', { name: '종무식 사진 1' })).toBeVisible()

    await closingCard('추억 보기').tap()
    const closing = report.getByRole('region', { name: '종무식 추억' })
    await expect(closing).toBeVisible()
    await expect(text).toHaveText('종무식, 2026년 12월 17일. 멋사의 마지막을 기록해보세요')
    await expect(closing.getByRole('button', { name: '사진 지우기' })).toHaveCount(0)
    await closing.getByRole('button', { name: '다음 장면' }).tap()
    await expect(text).toHaveText(/님의 기록$/)
    await expect(closing.getByRole('img', { name: '종무식 사진 1' }).last()).toBeVisible()
    page.once('dialog', (dialog) => dialog.accept())
    await closing.getByRole('button', { name: '사진 지우기' }).tap()
    await expect(closing).toHaveCount(0)
    await expect(addNote).toHaveText('지금까지 1장이 모였어요')
  })

  const ending = report.getByRole('region', { name: '엔딩 크레딧' })
  await test.step('마지막 추억에서 엔딩 크레딧으로', async () => {
    await closingCard('추억 보기').tap()
    const last = report.getByRole('region', { name: '종무식 추억' })
    await expect(last).toBeVisible()
    const toEnding = last.getByRole('button', { name: '🎬 엔딩 크레딧 보기' })
    for (let i = 0; i < 12 && !(await toEnding.isVisible()); i++) {
      await last.getByRole('button', { name: '다음 장면' }).tap({ timeout: 4000 }).catch(() => {})
    }
    await expect(toEnding).toBeVisible()
    await expect(text).toHaveText('모든 추억을 봤어요. 엔딩 크레딧으로 이어져요')
    await checkLayout(page, 'report end of the memories')
    await shot(page, 'report-5-last')
    await toEnding.tap()

    await expect(ending).toBeVisible()
    const roll = ending.locator('.rp-roll')
    await expect(roll).toContainText('멋쟁이사자처럼 홍익대학교')
    for (const name of ['황신애', '강채원', '피윤혁', '기획/디자인', '프론트엔드', '백엔드']) await expect(roll).toContainText(name)
    await expect(roll).not.toContainText('테스트')
    // The moments of the year, ending with 종무식.
    await expect(roll.locator('.rp-credit-moment').last()).toHaveText('종무식2026년 12월 17일')
    await expect(roll.locator('.rp-credit-moment')).toHaveCount(titles.length)
    await expect(ending.getByRole('heading', { name: '대표' })).toHaveCount(1)
    await shot(page, 'report-6-credits')
    await ending.getByRole('button', { name: '건너뛰기' }).tap()
    await expect(ending.locator('.rp-final-text')).toHaveText('1년 동안 고마웠어요항상 응원합니다')
    await expect(ending.locator('.rp-final-text')).toHaveJSProperty('innerText', '1년 동안 고마웠어요\n항상 응원합니다')
    const go = ending.getByRole('button', { name: '🎄 롤링페이퍼 쓰러 가기' })
    await expect(go).toBeVisible()
    await checkLayout(page, 'report ending')
    await shot(page, 'report-7-ending')
    await go.tap()
    await expect(report).toHaveCount(0)
    await expect(page).toHaveURL(/#\/people$/)
    await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
    await expect(page.locator('.name-card').filter({ hasText: '테스트' })).toHaveCount(0)
  })

  await test.step('다시 열어도 저절로 뜨지 않고, 📮 보고서 버튼으로 다시 보기', async () => {
    await page.reload()
    await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
    const reopen = page.getByRole('link', { name: '연말 보고서 보기' })
    await expect(reopen).toBeVisible()
    await expect(report).toHaveCount(0)
    await checkLayout(page, 'people with the report link')
    await expect(report).toHaveCount(0)

    await reopen.tap()
    await expect(page).toHaveURL(/#\/report$/)
    await expect(arrived).toBeVisible()
    await report.getByRole('button', { name: '확인하기' }).tap()
    await expect(text).toHaveText('올해 우리는')
    await report.getByRole('button', { name: '건너뛰기' }).tap()
    await expect(memories).toBeVisible()
    await report.getByRole('button', { name: '보고서 닫기' }).tap()
    await expect(report).toHaveCount(0)
    // Back where it was opened from.
    await expect(page).toHaveURL(/#\/people$/)
    await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  })

  await test.step('긴 이름에 관리 버튼까지 있어도 상단 바가 한 줄에 들어감', async () => {
    await page.evaluate(() => {
      const session = JSON.parse(localStorage.getItem('rp:session')!)
      session.member = { ...session.member, name: '남궁아주긴이름사자', president: true, staff: true }
      localStorage.setItem('rp:session', JSON.stringify(session))
    })
    await page.reload()
    await expect(page.getByRole('link', { name: '⚙️ 관리' })).toBeVisible()
    await expect(page.getByRole('link', { name: '연말 보고서 보기' })).toBeVisible()
    await checkLayout(page, 'top bar with a long name')
    await shot(page, 'report-8-topbar')
  })

  expect(errors).toEqual([])
  await context.close()
})
