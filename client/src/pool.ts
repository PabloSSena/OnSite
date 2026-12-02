import { create } from 'zustand'
import { POOL_X, POOL_Z } from './world'

// Keep dimensions and position in sync with server/pool.go.
export { POOL_X, POOL_Z }
export { POOL_FELT_Y } from './world'
export const BALL_RADIUS = 0.057
export const AIM_SWEEP = Math.PI / 15
export const MIN_CUE_REACH = .9
export const MAX_CUE_REACH = 2.05
export type PoolBall = { n: number; x: number; z: number; pocketed: boolean }
export type PoolAim = { player: string; angle: number; x: number; z: number; stroke: number; power: number }
export type PoolGame = {
  players: string[]; balls: PoolBall[]; turn: number; groups: string[]
  phase: 'waiting' | 'aiming' | 'rolling' | 'finished'
  winner: string; message: string; ballInHand: boolean; shot: number
  aim?: PoolAim | null
}
export const usePool = create<{
  game: PoolGame | null; open: boolean; near: boolean; angle: number; approach: number; error: string
  placement: { x: number; z: number }
}>(() => ({ game: null, open: false, near: false, angle: 0, approach: 0, error: '', placement: { x: 0, z: 1 } }))

export function nearPool(x: number, z: number) {
  return Math.hypot(Math.max(0, Math.abs(x - POOL_X) - 1.3),
    Math.max(0, Math.abs(z - POOL_Z) - 2.4)) <= 1.25
}
export function closePool() { usePool.setState({ open: false, error: '' }) }
export function stanceAngle(x: number, z: number, cue: Pick<PoolBall, 'x' | 'z'>) {
  return Math.atan2(POOL_X + cue.x - x, z - POOL_Z - cue.z)
}
export function cueReach(x: number, z: number, cue: Pick<PoolBall, 'x' | 'z'>) {
  const distance = Math.hypot(POOL_X + cue.x - x, POOL_Z + cue.z - z)
  return distance >= MIN_CUE_REACH && distance <= MAX_CUE_REACH
}
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export function openPool(x: number, z: number) {
  const cue = usePool.getState().game?.balls[0]
  const approach = cue ? stanceAngle(x, z, cue) : 0
  usePool.setState({ open: true, error: '', angle: approach, approach })
}
export function setPoolAim(angle: number) {
  const { approach } = usePool.getState()
  const offset = Math.max(-AIM_SWEEP, Math.min(AIM_SWEEP, angleDelta(angle, approach)))
  usePool.setState({ angle: angleDelta(approach + offset, 0) })
}
export function walkWithCue() {
  closePool()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  document.querySelector('canvas')?.requestPointerLock()?.catch(() => {})
}
let lastGame = ''
export function receivePool(game: PoolGame | null) {
  // Idle snapshots repeat the same rack. Do not rerender controls for those.
  const encoded = JSON.stringify(game)
  if (encoded !== lastGame || usePool.getState().game === null) {
    lastGame = encoded
    usePool.setState({ game })
  }
}
export const ballColors = ['#fff2dc', '#edbb32', '#396cca', '#ce4437', '#77459d',
  '#ed8537', '#348659', '#8e3435', '#171b1b']
