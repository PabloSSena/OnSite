import { test, expect } from '@playwright/test'
import { detectLanguage, translate } from '../src/i18n'

test('language selection respects saved choices and falls back to English', () => {
  expect(detectLanguage('en', ['pt-BR'])).toBe('en')
  expect(detectLanguage('pt-BR', ['en-US'])).toBe('pt-BR')
  expect(detectLanguage(null, ['pt-BR'])).toBe('pt-BR')
  expect(detectLanguage(null, ['pt-PT'])).toBe('pt-BR')
  expect(detectLanguage('invalid', ['fr'])).toBe('en')
  expect(detectLanguage(null, [])).toBe('en')
  expect(translate("{name}'s desk", 'pt-BR', { name: 'Ana {count}' })).toBe('Mesa de Ana {count}')
  expect(translate('Free desk', 'en')).toBe('Free desk')
  expect(translate('Unknown message', 'pt-BR')).toBe('Unknown message')
})

test('language label and dropdown stay vertically aligned in both languages', async ({ page }) => {
  await page.goto('/')
  for (const width of [960, 390]) {
    await page.setViewportSize({ width, height: 844 })
    for (const language of ['en', 'pt-BR']) {
      const picker = page.locator('.language-picker')
      await picker.locator('select').selectOption(language)
      const label = await picker.locator('label').boundingBox()
      const select = await picker.locator('select').boundingBox()
      expect(label).not.toBeNull()
      expect(select).not.toBeNull()
      expect(Math.abs(label!.y + label!.height / 2 - select!.y - select!.height / 2)).toBeLessThanOrEqual(1)
    }
  }
})

test('switching languages preserves the entry form and appearance and survives reload', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('What should we call you?').fill('Language tester')
  await page.getByLabel('Hair', { exact: true }).selectOption('bob')
  await page.getByLabel('Language', { exact: true }).selectOption('pt-BR')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
  await expect(page).toHaveTitle('Office • nosso espaço de trabalho')
  await expect(page.getByLabel('Como podemos chamar você?')).toHaveValue('Language tester')
  await expect(page.getByLabel('Cabelo', { exact: true })).toHaveValue('bob')
  await expect(page.getByRole('button', { name: 'Entrar no escritório' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Chanel', exact: true })).toHaveCount(1)
  await page.reload()
  await expect(page.getByLabel('Idioma', { exact: true })).toHaveValue('pt-BR')
  await page.getByLabel('Idioma', { exact: true }).selectOption('en')
  await expect(page.getByRole('button', { name: 'Join the office' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page).toHaveTitle('Office • our shared workspace')
})

test('Brazilian Portuguese browser locale selects Portuguese on the first visit', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'pt-BR', baseURL })
  try {
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByLabel('Idioma', { exact: true })).toHaveValue('pt-BR')
    await expect(page.getByRole('button', { name: 'Entrar no escritório' })).toBeVisible()
    await page.getByLabel('Idioma', { exact: true }).selectOption('en')
    await page.reload()
    await expect(page.getByLabel('Language', { exact: true })).toHaveValue('en')
  } finally { await context.close() }
})

test('language switching remains usable when preference storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('Storage blocked', 'SecurityError') } })
  })
  await page.goto('/')
  await page.getByLabel('Language', { exact: true }).selectOption('pt-BR')
  await expect(page.getByRole('button', { name: 'Entrar no escritório' })).toBeVisible()
  await page.getByLabel('Idioma', { exact: true }).selectOption('en')
  await expect(page.getByRole('button', { name: 'Join the office' })).toBeVisible()
})

test('in-game switching preserves the connection and translates controls and errors', async ({ page }) => {
  test.setTimeout(180000)
  const connections: string[] = []
  page.on('websocket', socket => connections.push(socket.url()))
  await page.goto('/')
  await page.getByLabel('What should we call you?').fill('Language tester')
  await page.getByRole('button', { name: 'Join the office' }).click()
  await expect(page.locator('.presence')).toContainText('Live')
  const count = connections.length
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByLabel('Language', { exact: true }).selectOption('pt-BR')
  await expect(page.getByRole('button', { name: 'Entrar na conversa por voz', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ligar câmera', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Personalizar personagem', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Seu personagem' })).toBeVisible()
  await page.getByRole('button', { name: 'Fechar personalização' }).click()
  await page.getByRole('button', { name: 'GIFs', exact: true }).click()
  await page.getByLabel('Link do GIF', { exact: true }).fill('https://example.com/not-a-gif')
  await page.getByRole('button', { name: 'GIF', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Use um link HTTPS direto .gif')
  await page.getByLabel('Idioma', { exact: true }).selectOption('en')
  await expect(page.getByRole('alert')).toContainText('Use a direct HTTPS .gif link')
  expect(connections.length).toBe(count)
  await page.getByRole('button', { name: 'Leave', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Join the office' })).toBeVisible()
})
