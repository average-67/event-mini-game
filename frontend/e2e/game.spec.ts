import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
  // a booth has no internet: the game asks its own server and nobody else
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:|data:|blob:)/.test(r.url())) throw new Error(`asked ${r.url()}`)
  })
})

/** Nothing is wider than the screen, and nothing breaks an accessibility rule. */
const sound = async (page: Page) => {
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('main .panel, main .btn, main h1, main li')]
      .filter((x) => x.getBoundingClientRect().right > window.innerWidth + 1)
      .map((x) => x.outerHTML.slice(0, 120)),
  )
  expect(wide).toEqual([])
  await page.waitForTimeout(1500) // colours are measured when nothing fades in any more
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([])
}

const phase = (page: Page, name: string) =>
  page.waitForSelector(`main[data-phase=${name}]`, { state: 'attached', timeout: 20_000 })

/** Shoot a target where it is now, as a mouse or a finger would. */
const shoot = async (page: Page, index = 0) => {
  await phase(page, 'aim')
  await page.waitForTimeout(400)
  const box = await page.locator('.chip').nth(index).boundingBox()
  if (!box) throw new Error('no target on the screen')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await phase(page, 'open')
}

const onward = async (page: Page) => {
  await page.waitForTimeout(750)
  await page.keyboard.press('Space')
}

test('a climb from the start screen to the board', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('name')).not.toHaveText('…')
  const name = await page.getByTestId('name').textContent()
  await sound(page)
  await page
    .getByRole('button', { name: /Hot Drop/ })
    .first()
    .click()
  await page.getByRole('button', { name: 'Play Hot Drop' }).click()
  for (let i = 0; i < 7; i++) {
    await phase(page, 'ask')
    await expect(page.getByTestId('question')).not.toBeEmpty()
    await expect(page.locator('.chip').first()).toBeHidden()
    await shoot(page, i % 5)
    await onward(page)
  }
  await phase(page, 'over')
  await expect(page.getByText('Rating')).toBeVisible()
  await sound(page)
  await page.getByRole('link', { name: 'Board' }).click()
  await expect(page.getByText(name!).first()).toBeVisible()
  await sound(page)
})

test('survival ends when three lives are gone', async ({ page }) => {
  await page.goto('/play?mode=survival&world=house')
  for (let i = 0; i < 60; i++) {
    await shoot(page)
    await onward(page)
    const next = await page.waitForSelector('main:is([data-phase=ask], [data-phase=over])')
    if ((await next.getAttribute('data-phase')) === 'over') break
  }
  await expect(page.getByText('of them safe')).toBeVisible()
})

test('the dog finds a wolf, once', async ({ page }) => {
  await page.goto('/play?mode=climb&world=avenue')
  await phase(page, 'aim')
  await page.getByRole('button', { name: /Send the dog/ }).click()
  await expect(page.locator('.chip[data-tone=sniffed]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /resting/ })).toBeDisabled()
})

test('a daily goes on after a reload', async ({ page }) => {
  await page.goto('/play?mode=daily&world=lanes')
  await shoot(page)
  await onward(page)
  await phase(page, 'aim')
  const question = await page.getByTestId('question').textContent()
  const score = await page.getByTestId('score').textContent()
  await page.reload()
  await expect(page.getByTestId('question')).toHaveText(question!)
  await expect(page.getByLabel('Call 2 of 7')).toBeVisible()
  await expect(page.getByTestId('score')).toHaveText(score!)
  await shoot(page)
  await expect(page.getByText('Too slow')).toHaveCount(0)
})

test('a duel on one keyboard @desktop', async ({ page }) => {
  await page.goto('/play?mode=duel&world=site')
  for (let i = 0; i < 5; i++) {
    await phase(page, 'aim')
    await page.keyboard.press('q')
    await page.keyboard.press('i')
    await phase(page, 'open')
    await onward(page)
  }
  await phase(page, 'over')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/side wins|draw/)
  await sound(page)
})

test('keys alone play a call, without motion @desktop', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/play?mode=climb&world=lanes')
  await phase(page, 'aim')
  const at = () => page.locator('.chip').first().boundingBox()
  const before = await at()
  await page.waitForTimeout(500)
  expect(await at()).toEqual(before)
  await page.locator('.chip').first().focus()
  await page.keyboard.press('Enter')
  await phase(page, 'open')
})

test('a booth gives the next visitor a fresh player @desktop', async ({ page }) => {
  await page.goto('/?booth=1')
  await expect(page.getByTestId('name')).not.toHaveText('…')
  const id = () => page.evaluate(() => JSON.parse(localStorage.getItem('offmeta.player')!).id)
  const first = await id()
  await page.getByRole('button', { name: /^Play / }).click()
  for (let i = 0; i < 7; i++) {
    await shoot(page)
    await onward(page)
  }
  await page.getByRole('button', { name: /Next player/ }).click()
  await phase(page, 'home')
  expect(await id()).not.toBe(first)
})
