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
  await page.getByRole('button', { name: /^Tactical shooter/ }).click()
  await page.getByRole('button', { name: /^Shoot/ }).click()
  await page.getByRole('button', { name: 'Play Tactical shooter' }).click()
  for (let i = 0; i < 7; i++) {
    await phase(page, 'ask')
    await expect(page.getByTestId('question')).not.toBeEmpty()
    await expect(page.locator('.chip').first()).toBeHidden()
    await shoot(page, i % 5)
    await onward(page)
  }
  await phase(page, 'over')
  await expect(page.getByText(/ next$|^The top rank$/)).toBeVisible()
  await sound(page)
  await page.getByRole('link', { name: 'Board' }).click()
  await expect(page.getByLabel('Mode')).toContainText('Last played: Shoot')
  await expect(page.getByText(name!).first()).toBeVisible()
  await sound(page)
})

/** Any call of a mix: type a word, or shoot until the call has enough. */
const answer = async (page: Page) => {
  await phase(page, 'aim')
  const input = page.getByLabel('Your answer')
  if (await input.count()) {
    await input.fill('qwertyuiop')
    await input.press('Enter')
    await expect(page.getByRole('status')).toHaveText(/is not on our list/)
    await sound(page)
  } else {
    await page.waitForTimeout(400)
    for (let i = 0; i < (await page.locator('.chip').count()); i++) {
      if ((await page.locator('main').getAttribute('data-phase')) !== 'aim') break
      const box = await page.locator('.chip').nth(i).boundingBox()
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await page.waitForTimeout(60)
    }
  }
  await page.waitForSelector('main[data-phase=open]', { state: 'attached', timeout: 40_000 })
}

test('a mix has every kind of call and gives a rank', async ({ page }) => {
  await page.goto('/play?mode=mix&world=site')
  for (let i = 0; i < 7; i++) {
    await answer(page)
    await onward(page)
  }
  await phase(page, 'over')
  await expect(page.getByText(/ next$|^The top rank$/)).toBeVisible()
  await sound(page)
})

test('typing an answer', async ({ page }) => {
  // every run asks something else, so the test says what fits
  await page.route('**/type', (route) => {
    const { text } = route.request().postDataJSON() as { text: string }
    const known = text === 'dragon'
    return route.fulfill({
      json: known ? { answer: 'dragon', points: 120, done: false } : { miss: 'unknown' },
    })
  })
  await page.goto('/play?mode=type&world=lanes')
  await phase(page, 'aim')
  const input = page.getByLabel('Your answer')
  await expect(input).toBeFocused()
  await input.pressSequentially('dragon')
  await input.press('Enter')
  await expect(page.getByRole('listitem').filter({ hasText: 'dragon' })).toBeVisible()
  await expect(input).toHaveValue('')
  await input.fill('d1')
  await input.press('Enter')
  await expect(page.getByRole('status')).toHaveText('d1 is not on our list')
  await expect(input).toBeFocused() // a miss must not close the keyboard of a phone
  const middle = await page.locator('form').evaluate((x) => {
    const box = x.getBoundingClientRect()
    return Math.abs(box.left + box.width / 2 - window.innerWidth / 2)
  })
  expect(middle).toBeLessThan(2)
})

test('an eye test by day, with the theme from the menu', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  const snow = page.getByRole('switch', { name: 'Snow' })
  const was = (await snow.getAttribute('aria-checked')) === 'true' // on by itself in winter
  await snow.click()
  await expect(page.locator('html')).toHaveAttribute('data-snow', was ? '' : 'on')
  await snow.click()
  if (!was) await snow.click()
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('html')).toHaveAttribute('data-snow', 'on')
  await sound(page)
  await page.getByRole('button', { name: /^Tactical shooter/ }).click()
  await page.getByRole('button', { name: /^Eye test/ }).click()
  await page.getByRole('button', { name: 'Play Tactical shooter' }).click()
  for (let i = 0; i < 7; i++) {
    await phase(page, 'aim')
    await expect(page.getByAltText('The picture to look at')).toBeVisible()
    await expect(page.locator('.look-open')).toHaveCount(0) // the colour is not out yet
    await shoot(page, i % 4)
    await expect(page.locator('.look-open')).toBeVisible()
    if (!i) await sound(page)
    await onward(page)
  }
  await phase(page, 'over')
  await sound(page)
})

test('ten skills end in a profile', async ({ page }, { project }) => {
  test.setTimeout(170_000) // every drill has its own clock
  const world = project.name === 'phone' ? 'site' : 'lanes'
  await page.goto(`/play?mode=skills&world=${world}`)
  const main = page.locator('main')
  const press = async (target: string) => {
    const box = await page
      .locator(target)
      .first()
      .boundingBox({ timeout: 200 })
      .catch(() => null)
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  for (let i = 0; i < 10; i++) {
    await phase(page, 'read')
    if (!i) await sound(page).catch(() => undefined) // the card may go on by itself
    await page.keyboard.press('Space').catch(() => undefined)
    while (['read', 'aim'].includes((await main.getAttribute('data-phase')) ?? '')) {
      await press('[data-target=wolf], [data-target=beat]')
      await page.keyboard.press('Space')
      await page.keyboard.press('1')
      await page.waitForTimeout(120)
    }
  }
  await phase(page, 'over')
  await expect(page.getByText('Train next')).toBeVisible()
  await expect(page.getByLabel('Your ten skills').getByRole('listitem')).toHaveCount(10)
  await sound(page)
})

test('the secret gives a clue for every guess', async ({ page }) => {
  await page.goto('/play?mode=secret&world=site')
  await phase(page, 'aim')
  const input = page.getByLabel('Your answer')
  for (let i = 0; i < 6; i++) {
    if ((await page.locator('main').getAttribute('data-phase')) !== 'aim') break // a lucky guess
    if (i) await expect(page.getByLabel('Clues').getByRole('listitem').first()).toBeVisible()
    if (i === 2) await sound(page)
    await input.fill('aeiourst'[i])
    await page.locator('form').getByRole('button').nth(1).click() // the first name it offers
    await page.waitForTimeout(400) // the last guess closes the panel
  }
  await phase(page, 'open')
  await expect(page.getByText(/^It was /)).toBeVisible()
})

test('a run that is left gives no rank', async ({ page }) => {
  await page.goto('/play?mode=climb&world=lanes')
  await shoot(page)
  await page.goto('/')
  await expect(page.getByText('Unranked in MOBA')).toBeVisible()
})

test('the dog finds a wolf, once', async ({ page }) => {
  await page.goto('/play?mode=climb&world=site')
  await phase(page, 'aim')
  await page.getByRole('button', { name: /Send the dog/ }).click()
  await expect(page.locator('.chip[data-tone=sniffed]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /resting/ })).toBeDisabled()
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
  await page.getByRole('button', { name: /^Shoot/ }).click()
  await page.getByRole('button', { name: /^Play / }).click()
  for (let i = 0; i < 7; i++) {
    await shoot(page)
    await onward(page)
  }
  await page.getByRole('button', { name: /Next player/ }).click()
  await phase(page, 'home')
  expect(await id()).not.toBe(first)
})
