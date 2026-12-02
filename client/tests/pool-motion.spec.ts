import { expect, test } from '@playwright/test'
import { poolStrokeOffset, visiblePoolCue } from '../src/poolMotion'
import type { PoolGame } from '../src/pool'

const game: PoolGame = {
  players: ['shooter', 'opponent'], balls: [{ n: 0, x: .2, z: 1, pocketed: false }],
  turn: 0, groups: ['', ''], phase: 'aiming', winner: '', message: '', ballInHand: false, shot: 0,
  aim: { player: 'shooter', angle: .3, x: .2, z: 1, stroke: 0, power: 0 },
}

test('an office bystander sees shared aim without joining or opening any pool UI', () => {
  expect(visiblePoolCue(game, 'bystander', false, -1)).toEqual(game.aim)
  expect(visiblePoolCue(game, 'opponent', false, -1)).toEqual(game.aim)
  expect(visiblePoolCue({ ...game, aim: null }, 'bystander', false, 0)).toBeNull()
})

test('local aiming responds immediately, but a shot keeps its shared anchor after the ball moves', () => {
  expect(visiblePoolCue(game, 'shooter', true, .5)?.angle).toBe(.5)
  const shot = { ...game, phase: 'rolling' as const, balls: [{ ...game.balls[0], z: -1 }],
    aim: { ...game.aim!, stroke: .4, power: .8 } }
  expect(visiblePoolCue(shot, 'shooter', false, 0)).toEqual(shot.aim)
  expect(visiblePoolCue(shot, 'bystander', false, 0)?.z).toBe(1)
})

test('the shared stroke pulls back, strikes forward, then settles with bounded motion', () => {
  expect(poolStrokeOffset(.6)).toBeCloseTo(0)
  expect(poolStrokeOffset(.36)).toBeGreaterThan(.14)
  expect(poolStrokeOffset(.24)).toBeCloseTo(-.12)
  expect(poolStrokeOffset(0)).toBe(0)
  for (let remaining = 0; remaining <= .6; remaining += .01) {
    const offset = poolStrokeOffset(remaining, .8)
    expect(Number.isFinite(offset)).toBe(true)
    expect(offset).toBeGreaterThanOrEqual(-.121)
    expect(offset).toBeLessThanOrEqual(.161)
  }
})
