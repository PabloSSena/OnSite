import { test, expect } from '@playwright/test'
import { openMenu } from './helpers'
import { defaultAppearance, HAIR_STYLES, parseAppearance } from '../src/appearance'

test('appearance accepts only complete palette-based choices', () => {
  const appearance = defaultAppearance()
  expect(parseAppearance(appearance)).toEqual(appearance)
  expect(parseAppearance({ ...appearance, topColor: '#123456' })).toBeNull()
  expect(parseAppearance({ ...appearance, hair: 'unknown' })).toBeNull()
  expect(parseAppearance({ ...appearance, hat: 'unknown' })).toBeNull()
  expect(parseAppearance({ ...appearance, topColor: '#ffd43b' })).toBeNull()
  for (const hat of ['none', 'beanie', 'cap', 'engineer', 'cowboy', 'feather']) {
    const selected = { ...appearance, hat, hatColor: '#ffd43b' }
    expect(parseAppearance(selected)).toEqual(selected)
  }
  expect(parseAppearance({ ...appearance, backpack: 'false' })).toBeNull()
  expect(parseAppearance({ ...appearance, extra: true })).toBeNull()
  expect(parseAppearance(null)).toBeNull()
})

test('every hairstyle is valid with every hat', () => {
  for (const [hair] of HAIR_STYLES) {
    for (const hat of ['none', 'beanie', 'cap', 'engineer', 'cowboy', 'feather']) {
      const selected = { ...defaultAppearance(), hair, hat }
      expect(parseAppearance(selected)).toEqual(selected)
    }
  }
})

test('hairstyle previews render and selections persist', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByLabel('Hat', { exact: true }).selectOption('none')
  for (const [hair, label] of HAIR_STYLES) {
    await page.getByLabel('Hair', { exact: true }).selectOption({ label })
    await expect(page.getByLabel('Hair', { exact: true })).toHaveValue(hair)
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('office-appearance-v1') ?? '{}').hair)).toBe(hair)
    await page.locator('.character-preview').screenshot({ path: testInfo.outputPath(`hair-${hair}.png`) })
  }
  await page.getByLabel('Hair', { exact: true }).selectOption('braids')
  await page.getByRole('button', { name: 'Hair color: Blond', exact: true }).click()
  await page.reload()
  await expect(page.getByLabel('Hair', { exact: true })).toHaveValue('braids')
  await expect(page.getByRole('button', { name: 'Hair color: Blond', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})

test('customization persists and live changes reach a second player', async ({ context }, testInfo) => {
  test.setTimeout(180000)
  const ana = await context.newPage()
  const bia = await context.newPage()
  const errors: string[] = []
  for (const page of [ana, bia]) page.on('pageerror', error => errors.push(error.message))
  await ana.goto('/')
  await ana.getByLabel('Hair', { exact: true }).selectOption('ponytail')
  await ana.getByRole('button', { name: 'Top color: Rose', exact: true }).click()
  await ana.getByLabel('Hat', { exact: true }).selectOption('engineer')
  await expect(ana.getByRole('button', { name: 'Hat color: Safety yellow', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(ana.locator('.character-preview canvas')).toBeVisible()
  await ana.locator('.character-preview').screenshot({ path: testInfo.outputPath('engineer-preview.png') })
  await ana.getByLabel('Wear backpack').uncheck()
  await ana.reload()
  await expect(ana.getByLabel('Hair', { exact: true })).toHaveValue('ponytail')
  await expect(ana.getByLabel('Hat', { exact: true })).toHaveValue('engineer')
  await expect(ana.getByLabel('Wear backpack')).not.toBeChecked()
  await expect(ana.locator('input[type=color]')).toHaveCount(0)
  let remote: { hair?: string; hat?: string; hatColor?: string; face?: string; topColor?: string } = {}
  bia.on('websocket', ws => ws.on('framereceived', frame => {
    const message = JSON.parse(frame.payload.toString())
    const player = message.players?.find((p: { name: string }) => p.name === 'Appearance Ana')
      ?? (message.player?.name === 'Appearance Ana' ? message.player : undefined)
    if (player) remote = player.appearance
  }))
  for (const [page, name] of [[ana, 'Appearance Ana'], [bia, 'Appearance Bia']] as const) {
    await page.goto('/')
    await page.getByLabel('What should we call you?').fill(name)
    await page.getByRole('button', { name: 'Join the office' }).click()
    await expect(page.locator('.presence')).toContainText('Live', { timeout: 30000 })
  }
  await expect.poll(() => remote.hair).toBe('ponytail')
  await expect.poll(() => remote.topColor).toBe('#ff7c9a')
  await expect.poll(() => remote.hat).toBe('engineer')
  await expect.poll(() => remote.hatColor).toBe('#ffd43b')
  await openMenu(ana)
  await ana.getByRole('button', { name: 'Customize character', exact: true }).click()
  const dialog = ana.getByRole('dialog', { name: 'Customize character' })
  await dialog.getByLabel('Hair', { exact: true }).selectOption('braids')
  await dialog.getByLabel('Face', { exact: true }).selectOption('surprised')
  await expect.poll(() => remote.hair).toBe('braids')
  await expect.poll(() => remote.face).toBe('surprised')
  for (const [hair] of HAIR_STYLES) {
    await dialog.getByLabel('Hair', { exact: true }).selectOption(hair)
    await expect.poll(() => remote.hair).toBe(hair)
  }
  for (const hat of ['cowboy', 'feather', 'beanie', 'cap', 'none', 'engineer']) {
    await dialog.getByLabel('Hat', { exact: true }).selectOption(hat)
    await expect.poll(() => remote.hat).toBe(hat)
    if (hat === 'cowboy' || hat === 'feather') {
      await dialog.locator('.character-preview').screenshot({ path: testInfo.outputPath(`${hat}-preview.png`) })
    }
  }
  await dialog.getByRole('button', { name: 'Hat color: Sky', exact: true }).click()
  await expect.poll(() => remote.hatColor).toBe('#72baff')
  await dialog.getByRole('button', { name: 'Close customization' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(ana.locator('.presence')).toContainText('Live')
  expect(errors).toEqual([])
})
