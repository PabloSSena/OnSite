import { test, expect } from '@playwright/test'

test('character preview captures dragging, releases outside, and supports keyboard rotation', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const preview = page.getByRole('group', { name: 'Rotating character preview' })
  await expect(preview.locator('canvas')).toBeVisible()
  await expect(preview).toHaveCSS('cursor', 'grab')
  const box = (await preview.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await expect(preview).toHaveCSS('cursor', 'grabbing')
  await page.mouse.move(box.x + box.width + 20, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(preview).not.toHaveAttribute('data-dragging')
  await expect(preview).toHaveCSS('cursor', 'grab')
  await page.getByLabel('Bottoms', { exact: true }).selectOption('shorts')
  await preview.focus()
  await preview.press('ArrowLeft')
  await preview.press('ArrowRight')
  await expect(preview).toBeFocused()
  await preview.screenshot({ path: testInfo.outputPath('manually-rotated-preview.png') })
  expect(errors).toEqual([])
})

test('touch preview allows horizontal dragging and cleans up a cancelled gesture', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  try {
    await page.goto('/')
    const preview = page.getByRole('group', { name: 'Rotating character preview' })
    await expect(preview).toHaveCSS('touch-action', 'pan-y')
    await preview.scrollIntoViewIfNeeded()
    const box = (await preview.boundingBox())!
    const session = await context.newCDPSession(page)
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ ...point, x: point.x + 60 }],
    })
    await expect(preview).toHaveAttribute('data-dragging', 'true')
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(preview).not.toHaveAttribute('data-dragging')
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await expect(preview).toHaveAttribute('data-dragging', 'true')
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(preview).not.toHaveAttribute('data-dragging')
  } finally {
    await context.close()
  }
})
