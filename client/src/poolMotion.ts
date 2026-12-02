import type { PoolAim, PoolGame } from './pool'

export function visiblePoolCue(game: PoolGame | null, id: string | null, open: boolean, angle: number): PoolAim | null {
  if (!game) return null
  // Never gate shared motion on the observer opening a panel or joining the match.
  if (game.aim && (game.aim.stroke > 0 || game.aim.player !== id)) return game.aim
  if (id && open && game.phase === 'aiming' && game.players[game.turn] === id && !game.ballInHand && !game.balls[0].pocketed) {
    return { player: id, angle, x: game.balls[0].x, z: game.balls[0].z, stroke: 0, power: 0 }
  }
  return game.aim ?? null
}

export function poolStrokeOffset(remaining: number, power = 1) {
  if (remaining <= 0) return 0
  const t = Math.max(0, Math.min(1, 1 - remaining / .6))
  const amount = .08 + Math.max(0, Math.min(1, power)) * .08
  if (t < .4) return amount * t / .4
  if (t < .6) return amount - (amount + .12) * (t - .4) / .2
  return -.12 * (1 - (t - .6) / .4)
}
