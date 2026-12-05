import { expect, test, type Browser, type Page } from '@playwright/test'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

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

/** The four tabs, short enough to sit side by side on the narrowest phone. */
const TABS = ['편지 쓰기', '내가 쓴 편지', '내 트리', '공용 트리']
/** A letter to everyone, written anonymously by the 아기사자 before the reveal. */
const TO_ALL = { content: '모두 메리 크리스마스! 한 해 동안 고마웠어요 ⛄', stationery: '눈 오는 밤' }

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

async function fillLogin(page: Page, name: string, code: string) {
  await page.getByLabel('이름').fill(name)
  await page.getByLabel('입장코드').fill(code)
  await page.getByRole('button', { name: '입장하기' }).tap()
}

/** Logs in on a fresh phone; staff, the president and a 아기사자 who already has their own code go straight in. */
async function inPhone(browser: Browser, use: object, who: typeof MEMBER, steps: (page: Page) => Promise<void>) {
  const context = await browser.newContext(use)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByText(LOGIN_HINT)).toBeVisible()
  await checkLayout(page, 'login')
  await fillLogin(page, who.name, who.code)
  await expect(page.getByRole('heading', { name: '누구에게 쓸까요?' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '입장코드 바꾸기' })).toHaveCount(0)
  await steps(page)
  expect(errors).toEqual([])
  await context.close()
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
  await startServer(new Date(Date.now() + 3600_000).toISOString())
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
      await expect(page.getByText('12월 17일 18:00에 공용 트리가 열리면 모두가 함께 읽어요')).toBeVisible()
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
      await page.getByRole('link', { name: '공용 트리', exact: true }).tap()
      expect((await locked).status()).toBe(403)
      await expect(page.getByRole('heading', { name: '공용 트리' })).toBeVisible()
      await expect(page.getByRole('status')).toContainText('트리가 열려요')
      await expect(page.getByLabel('공개까지 남은 시간')).toHaveText(/^(\d+일 )?\d{2}:\d{2}:\d{2}$/)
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

  // The president received a single paper: the long one from the part staff, under their real name.
  const shared = ROLES.find((r) => r.to === PRESIDENT)!
  await test.step('대표: 8 받은 카드를 공용 트리에 공유', () =>
    inPhone(browser, phone, PRESIDENT, async (page) => {
      await page.getByRole('link', { name: '내 트리' }).tap()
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
    await page.getByRole('link', { name: '공용 트리', exact: true }).tap()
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
      await page.getByRole('link', { name: '내 트리' }).tap()
      await page.getByTestId('christmas-tree').getByRole('button').first().tap()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: '공유 취소' }).tap()
      await expect(dialog.getByRole('button', { name: '공용 트리에 공유하기' })).toBeVisible()
      await dialog.getByRole('button', { name: '닫기' }).tap()
      expect(await publicCards(page, 1)).toEqual([letterCard])
    }))
})
