import { expect, test } from '@playwright/test'
import { walkUntilSent } from './helpers'
import type { PoolGame } from '../src/pool'

test('an ordinary office player sees aiming and the stroke without opening Watch game', async ({ page }) => {
  test.setTimeout(180000)
  let game: PoolGame | undefined
  let movingReady = false
  const strokes: number[] = [], errors: string[] = [], poolCommands: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('websocket', ws => {
    ws.on('framesent', frame => {
      const m = JSON.parse(frame.payload.toString())
      if (m.type === 'pool') poolCommands.push(m.action)
      if (m.type === 'move') movingReady = true
    })
    ws.on('framereceived', frame => {
      const m = JSON.parse(frame.payload.toString())
      if (m.world?.pool) {
        game = m.world.pool
        if (game?.aim?.stroke && game.aim.stroke > 0) strokes.push(game.aim.stroke)
      }
    })
  })
  const sockets: WebSocket[] = []
  let aimTimer: ReturnType<typeof setInterval> | undefined
  const url = process.env.OFFICE_WS_URL ??
    (process.env.OFFICE_URL ?? 'http://localhost:8081').replace(/^http/, 'ws') + '/ws'
  async function player(name: string, targetX: number, targetZ: number) {
    const ws = new WebSocket(url)
    sockets.push(ws)
    let id = ''
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', name }))
    ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.type === 'welcome') id = m.id }
    await expect.poll(() => id).not.toBe('')
    let x = 0, z = 6
    for (const [tx, tz] of [[0, 1.3], [targetX, 1.3], [targetX, targetZ]]) {
      while (Math.hypot(tx - x, tz - z) > .001) {
        const d = Math.hypot(tx - x, tz - z), step = Math.min(.2, d)
        x += (tx - x) / d * step; z += (tz - z) / d * step
        ws.send(JSON.stringify({ type: 'move', x, z, animation: 'walk' }))
        await new Promise(resolve => setTimeout(resolve, 55))
      }
    }
    ws.send(JSON.stringify({ type: 'move', x, z, animation: 'idle' }))
    ws.send(JSON.stringify({ type: 'pool', action: 'join' }))
    return { ws, id }
  }
  try {
    await page.setViewportSize({ width: 640, height: 480 })
    await page.goto('/')
    await page.getByLabel('What should we call you?').fill('Office bystander')
    await page.getByRole('button', { name: 'Join the office' }).click()
    await expect.poll(() => !!game).toBe(true)
    await expect.poll(() => movingReady, { timeout: 30000 }).toBe(true)
    await expect(async () => {
      await page.bringToFront()
      await page.locator('canvas').click({ position: { x: 400, y: 250 }, timeout: 15000 })
      expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true)
    }).toPass({ timeout: 30000, intervals: [500] })
    await walkUntilSent(page, 'KeyW', 'z', '<=', 1.4)
    await walkUntilSent(page, 'KeyA', 'x', '<=', -3.1)
    await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', {
      movementX: -.65 / .002, movementY: .25 / .002,
    })))
    await page.keyboard.press('Escape')
    const shooter = await player('Visible shooter', -5.3, .4)
    await player('Visible opponent', -7.2, -2.5)
    await expect.poll(() => game?.phase).toBe('aiming')
    let angle = .1
    const publish = () => shooter.ws.send(JSON.stringify({ type: 'pool', action: 'aim', angle }))
    publish(); aimTimer = setInterval(publish, 150)
    await expect.poll(() => game?.aim?.player).toBe(shooter.id)
    await expect.poll(() => game?.aim?.angle).toBe(.1)
    await expect(page.getByRole('region', { name: 'Office Lounge 8-ball' })).toHaveCount(0)
    expect(poolCommands).toEqual([])
    await page.screenshot({ path: 'test-results/pool-bystander-aim.png' })
    angle = -Math.PI / 15
    await expect.poll(() => game?.aim?.angle).toBeCloseTo(angle)
    await page.screenshot({ path: 'test-results/pool-bystander-aim-left.png' })
    angle = Math.PI / 15
    await expect.poll(() => game?.aim?.angle).toBeCloseTo(angle)
    await page.screenshot({ path: 'test-results/pool-bystander-aim-right.png' })
    angle = .1
    await expect.poll(() => game?.aim?.angle).toBeCloseTo(angle)
    shooter.ws.send(JSON.stringify({ type: 'pool', action: 'shoot', angle: .1, power: .8 }))
    clearInterval(aimTimer); aimTimer = undefined
    await expect.poll(() => strokes.length).toBeGreaterThan(2)
    expect(strokes[0]).toBeGreaterThan(strokes[strokes.length - 1])
    await expect.poll(() => game?.aim, { timeout: 5000 }).toBeNull()
    await expect(page.getByRole('region', { name: 'Office Lounge 8-ball' })).toHaveCount(0)
    expect(poolCommands).toEqual([])
    expect(errors).toEqual([])
  } finally {
    clearInterval(aimTimer)
    for (const ws of sockets) ws.close()
  }
})
