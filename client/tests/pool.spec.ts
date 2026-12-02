import { test, expect, type Page } from '@playwright/test'
import { AIM_SWEEP, angleDelta, nearPool, POOL_FELT_Y, POOL_X, POOL_Z, setPoolAim, stanceAngle, usePool, type PoolGame } from '../src/pool'
import { blocked, poolCollider } from '../src/world'
import { walkUntilSent } from './helpers'

test('pool collision and reach agree with the lounge placement', () => {
  expect(blocked(POOL_X, POOL_Z)).toBe(true)
  expect(blocked(POOL_X, POOL_Z + 3)).toBe(false)
  expect(nearPool(POOL_X, POOL_Z + 3)).toBe(true)
  expect(nearPool(0, 6)).toBe(false)
  expect(POOL_FELT_Y).toBe(.75)
  expect(1.4 - POOL_FELT_Y).toBeGreaterThanOrEqual(.6)
  const top = poolCollider.position[1] + poolCollider.size[1] / 2
  expect(top).toBeCloseTo(POOL_FELT_Y + .085)
  expect(blocked(POOL_X, POOL_Z, top - .01)).toBe(true)
  expect(blocked(POOL_X, POOL_Z, top)).toBe(false)
})

test('walking around the cue ball changes the approach and fine aim stays within the stance', () => {
  const cue = { x: 0, z: 0 }
  expect(stanceAngle(POOL_X, POOL_Z + 3, cue)).toBe(0)
  expect(stanceAngle(POOL_X + 3, POOL_Z, cue)).toBeCloseTo(-Math.PI / 2)
  expect(Math.abs(stanceAngle(POOL_X, POOL_Z - 3, cue))).toBeCloseTo(Math.PI)
  usePool.setState({ approach: 3.1, angle: 3.1 })
  setPoolAim(-3.1)
  expect(Math.abs(angleDelta(usePool.getState().angle, 3.1))).toBeLessThan(.1)
  setPoolAim(0)
  expect(Math.abs(angleDelta(usePool.getState().angle, 3.1))).toBeCloseTo(AIM_SWEEP)
  usePool.setState({ approach: 0, angle: 0 })
})

test('two browser players can join, shoot, watch, and leave the lounge match', async ({ page: a, context }) => {
  test.setTimeout(180000)
  const b = await context.newPage()
  const games = new Map<Page, PoolGame>()
  const ready = new Set<Page>()
  const heldCues = new Map<Page, number>()
  const errors: string[] = []
  async function enter(p: Page, name: string) {
    // Keep GPU headroom for two live WebGL views in software-rendered CI.
    await p.setViewportSize({ width: 640, height: 480 })
    p.on('pageerror', e => errors.push(e.message))
    p.on('websocket', ws => {
      ws.on('framereceived', frame => {
        const m = JSON.parse(frame.payload.toString())
        if (m.world?.pool) games.set(p, m.world.pool)
        if (m.players) heldCues.set(p, m.players.filter((player: { holding: string }) => player.holding === 'cue').length)
      })
      ws.on('framesent', frame => {
        if (JSON.parse(frame.payload.toString()).type === 'move') ready.add(p)
      })
    })
    await p.bringToFront()
    await p.goto('/')
    await p.getByLabel('What should we call you?').fill(name)
    await p.getByRole('button', { name: 'Join the office' }).click()
    await expect.poll(() => games.has(p)).toBe(true)
    await expect.poll(() => ready.has(p), { timeout: 30000 }).toBe(true)
    await expect(async () => {
      await p.bringToFront()
      // The scene is already producing moves. Use a trusted mouse click without
      // waiting for two stable animation frames across two software-rendered tabs.
      await p.mouse.click(400, 250)
      expect(await p.evaluate(() => !!document.pointerLockElement)).toBe(true)
    }).toPass({ timeout: 30000, intervals: [500] })
    await walkUntilSent(p, 'KeyW', 'z', '<=', 1.4)
    await walkUntilSent(p, 'KeyA', 'x', '<=', -5.1)
    await walkUntilSent(p, 'KeyW', 'z', '<=', .45)
    await p.keyboard.press('KeyE')
    await p.getByRole('button', { name: 'Join the table' }).click()
    await expect(p.locator('.pool-carry-status')).toContainText('Cue in hand')
  }
  await enter(a, 'Alex Two Tabs')
  await enter(b, 'Jamie Two Tabs')
  await expect.poll(() => heldCues.get(a)).toBe(2)
  await expect.poll(() => heldCues.get(b)).toBe(2)
  await expect(b.getByRole('button', { name: 'Take the shot' })).toHaveCount(0)
  await a.bringToFront()
  await a.locator('.pool-open').click()
  await a.getByRole('button', { name: 'Take the shot' }).click()
  await expect.poll(() => games.get(b)?.phase).toBe('rolling')
  await expect.poll(() => games.get(a)?.phase, { timeout: 30000 }).not.toBe('rolling')
  await b.bringToFront()
  await b.locator('.pool-open').click()
  await b.getByRole('button', { name: 'Leave match' }).click()
  await expect.poll(() => games.get(a)?.phase).toBe('waiting')
  expect(games.get(a)?.players).toHaveLength(1)
  expect(errors).toEqual([])
})

test('first-person pool controls play a synchronized match with a protocol peer and spectator', async ({ page }) => {
  test.setTimeout(240000)
  const errors: string[] = []
  let position = { x: 0, z: 6 }, id = '', game: PoolGame | undefined
  let holding = '', shotAngle: number | undefined
  page.on('pageerror', e => errors.push(e.stack ?? e.message))
  page.on('websocket', ws => {
    ws.on('framesent', frame => {
      const m = JSON.parse(frame.payload.toString())
      if (m.type === 'move') position = { x: m.x, z: m.z }
      if (m.type === 'pool' && m.action === 'shoot') shotAngle = m.angle
    })
    ws.on('framereceived', frame => {
      const m = JSON.parse(frame.payload.toString())
      if (m.type === 'welcome') id = m.id
      if (m.world?.pool) game = m.world.pool
      if (m.players) holding = m.players.find((p: { id: string; holding: string }) => p.id === id)?.holding ?? holding
    })
  })
  const sockets: WebSocket[] = []
  const url = process.env.OFFICE_WS_URL ??
    (process.env.OFFICE_URL ?? 'http://localhost:8081').replace(/^http/, 'ws') + '/ws'
  async function peer(name: string) {
    const ws = new WebSocket(url)
    sockets.push(ws)
    const state = { id: '', game: undefined as PoolGame | undefined, ws }
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', name }))
    ws.onmessage = e => {
      const m = JSON.parse(String(e.data))
      if (m.type === 'welcome') state.id = m.id
      if (m.world?.pool) state.game = m.world.pool
    }
    await expect.poll(() => !!state.id).toBe(true)
    return state
  }
  try {
    await page.goto('/')
    await page.getByLabel('What should we call you?').fill('Alex Pool')
    await page.getByRole('button', { name: 'Join the office' }).click()
    await expect.poll(() => !!id).toBe(true)
    await expect(async () => {
      await page.locator('canvas').click({ position: { x: 500, y: 300 } })
      expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true)
    }).toPass({ timeout: 30000, intervals: [500] })
    await walkUntilSent(page, 'KeyW', 'z', '<=', 1.4)
    await walkUntilSent(page, 'KeyA', 'x', '<=', -5.1)
    await walkUntilSent(page, 'KeyW', 'z', '<=', .45)
    await expect(page.locator('.pool-open')).toBeVisible()
    await page.keyboard.press('KeyE')
    const panel = page.getByRole('region', { name: 'Office Lounge 8-ball' })
    await expect(panel).toBeVisible()
    await page.getByRole('button', { name: 'Join the table' }).click()
    await expect(panel).toHaveCount(0)
    await expect(page.locator('.pool-carry-status')).toContainText('Cue in hand')
    await expect.poll(() => holding).toBe('cue')
    await page.screenshot({ path: 'test-results/pool-carry-cue.png' })
    const before = { ...position }
    await page.locator('canvas').click({ position: { x: 500, y: 300 } })
    await walkUntilSent(page, 'KeyD', 'x', '>=', before.x + .5)
    expect(position.x).toBeGreaterThan(before.x + .4)
    expect(holding).toBe('cue')
    await page.keyboard.press('KeyE')
    await expect(panel).toBeVisible()
    await page.getByRole('button', { name: 'Walk with cue' }).click()
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true)
    await walkUntilSent(page, 'KeyA', 'x', '<=', before.x)
    await page.keyboard.press('KeyE')
    await expect(panel).toBeVisible()
    expect(game?.players).toHaveLength(1)
    await page.setViewportSize({ width: 390, height: 844 })
    const bounds = await panel.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390)
    await page.screenshot({ path: 'test-results/pool-mobile.png' })
    await page.setViewportSize({ width: 960, height: 600 })
    const opponent = await peer('Jamie Pool')
    // A real peer walks at accepted speed; no teleport or test-only server endpoint.
    let x = 0, z = 6
    for (const [tx, tz] of [[0, 1.3], [-5.3, 1.3], [-5.3, .7]]) {
      while (Math.hypot(tx - x, tz - z) > .001) {
        const d = Math.hypot(tx - x, tz - z), step = Math.min(.2, d)
        x += (tx - x) / d * step; z += (tz - z) / d * step
        opponent.ws.send(JSON.stringify({ type: 'move', x, z, animation: 'walk' }))
        await new Promise(resolve => setTimeout(resolve, 55))
      }
    }
    opponent.ws.send(JSON.stringify({ type: 'pool', action: 'join' }))
    await expect(page.getByRole('button', { name: 'Take the shot' })).toBeVisible()
    expect(game?.players).toEqual([id, opponent.id])
    await page.getByRole('slider', { name: 'Pool shot power' }).fill('.85')
    await page.getByRole('slider', { name: 'Pool aim' }).fill(String(-AIM_SWEEP))
    await page.screenshot({ path: 'test-results/pool-player-aim-left.png' })
    await page.getByRole('slider', { name: 'Pool aim' }).fill(String(AIM_SWEEP))
    await page.screenshot({ path: 'test-results/pool-player-aim-right.png' })
    await page.getByRole('slider', { name: 'Pool aim' }).fill('0')
    const expectedAngle = stanceAngle(position.x, position.z, game!.balls[0])
    await page.screenshot({ path: 'test-results/pool-first-person.png' })
    await page.getByRole('button', { name: 'Take the shot' }).click()
    await expect.poll(() => shotAngle).toBeCloseTo(expectedAngle)
    await expect(panel).toHaveCount(0)
    await expect.poll(() => opponent.game?.phase).toBe('rolling')
    const spectator = await peer('Pool spectator')
    expect(spectator.game?.shot).toBe(1)
    await expect.poll(() => game?.phase, { timeout: 30000 }).not.toBe('rolling')
    await expect.poll(() => spectator.game?.phase).toBe(game!.phase)
    expect(spectator.game?.balls).toEqual(game?.balls)
    opponent.ws.send(JSON.stringify({ type: 'pool', action: 'leave' }))
    await expect.poll(() => game?.phase).toBe('waiting')
    expect(game?.players).toEqual([id])
    expect(game?.shot).toBe(0)
    expect(holding).toBe('cue')
    await page.locator('canvas').click({ position: { x: 500, y: 300 } })
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true)
    await page.keyboard.press('KeyG')
    await expect.poll(() => holding).toBe('none')
    await expect.poll(() => game?.players.length).toBe(0)
    expect(errors).toEqual([])
  } finally { for (const ws of sockets) ws.close() }
})
