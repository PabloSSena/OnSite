import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { HAND_GRIP, SHOULDER, UPPER_ARM } from './avatarShape'
import { BALL_RADIUS, POOL_FELT_Y, POOL_X, POOL_Z, type PoolAim } from './pool'

export const CUE_HEIGHT = POOL_FELT_Y + BALL_RADIUS + .005
export const CUE_ORIGIN = 1.25
export const poolVisual = { pose: null as ReturnType<typeof poolPose> | null }

// Both the world cue and the avatar use these exact grip targets, not independent
// angle guesses. The bridge stays planted while the rear hand follows the stroke.
export function poolPose(aim: PoolAim, player: { x: number; y: number; z: number }, stroke = 0) {
  const ball = new Vector3(POOL_X + aim.x, CUE_HEIGHT, POOL_Z + aim.z)
  const distance = Math.hypot(ball.x - player.x, ball.z - player.z)
  const rear = Math.max(.8, Math.min(1.5, distance - .45))
  const bridge = rear - .3
  const cueRotation = new Quaternion().setFromEuler(new Euler(0, -aim.angle, 0))
  const hands = [
    new Vector3(-.025, -.017, bridge).applyQuaternion(cueRotation).add(ball),
    new Vector3(0, -.005, rear + stroke).applyQuaternion(cueRotation).add(ball),
  ]
  const stance = Math.atan2(ball.x - player.x, player.z - ball.z)
  const rootRotation = new Quaternion().setFromEuler(new Euler(0, -stance, 0))
  const torsoRotation = new Quaternion().setFromEuler(new Euler(-.26, 0, 0))
  // Keep the stance fixed during fine aim: only the hands track cue rotation.
  const shoulderCentre = new Vector3(0, .06, (rear + bridge) / 2 + .15)
    .applyQuaternion(rootRotation).add(ball)
  const torsoLocal = shoulderCentre.clone().sub(new Vector3(player.x, player.y, player.z))
    .applyQuaternion(rootRotation.clone().invert())
    .sub(new Vector3(0, SHOULDER.y, SHOULDER.z).applyQuaternion(torsoRotation))
  const torsoWorld = torsoLocal.clone().applyQuaternion(rootRotation).add(new Vector3(player.x, player.y, player.z))
  const inverse = new Matrix4().compose(torsoWorld, rootRotation.clone().multiply(torsoRotation),
    new Vector3(1, 1, 1)).invert()
  return {
    player: aim.player, ball, angle: aim.angle, stroke, rear, bridge,
    rootRotation, torsoRotation, torsoLocal, hands,
    armTargets: hands.map(hand => hand.clone().applyMatrix4(inverse)),
  }
}

export function poolArmPose(origin: Vector3, target: Vector3) {
  const grip = target.clone().sub(origin)
  const distance = Math.max(.001, Math.min(UPPER_ARM + HAND_GRIP - .0001, grip.length()))
  const elbow = Math.acos(Math.max(-1, Math.min(1,
    (distance ** 2 - UPPER_ARM ** 2 - HAND_GRIP ** 2) / (2 * UPPER_ARM * HAND_GRIP))))
  const shoulder = new Euler(
    Math.atan2(Math.hypot(grip.x, grip.z), -grip.y)
      - Math.atan2(HAND_GRIP * Math.sin(elbow), UPPER_ARM + HAND_GRIP * Math.cos(elbow)),
    Math.atan2(-grip.x, -grip.z), 0, 'YXZ')
  return { shoulder, elbow }
}
