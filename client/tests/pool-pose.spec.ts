import { expect, test } from '@playwright/test'
import { Euler, Group, Vector3 } from 'three'
import { HAND_GRIP, SHOULDER, UPPER_ARM } from '../src/avatarShape'
import { AIM_SWEEP, POOL_X, POOL_Z, type PoolAim } from '../src/pool'
import { CUE_HEIGHT, poolArmPose, poolPose } from '../src/poolPose'

const aim: PoolAim = { player: 'a', x: .2, z: .4, angle: 0, stroke: 0, power: 1 }

test('both avatar wrists reach the same cue grips for every supported stance and stroke', () => {
  for (const distance of [.9, 1.2, 1.6, 1.95, 2.05]) {
    for (const stance of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      for (const fine of [-AIM_SWEEP, 0, AIM_SWEEP]) {
        for (const stroke of [-.12, 0, .16]) {
          const player = { x: POOL_X + aim.x - Math.sin(stance) * distance, y: 0,
            z: POOL_Z + aim.z + Math.cos(stance) * distance }
          const pose = poolPose({ ...aim, angle: stance + fine }, player, stroke)
          const root = new Group()
          root.position.set(player.x, player.y, player.z); root.quaternion.copy(pose.rootRotation)
          const torso = new Group()
          torso.position.copy(pose.torsoLocal); torso.quaternion.copy(pose.torsoRotation); root.add(torso)
          for (let side = 0; side < 2; side++) {
            const origin = new Vector3((side ? 1 : -1) * SHOULDER.x, SHOULDER.y, SHOULDER.z)
            expect(origin.distanceTo(pose.armTargets[side])).toBeLessThan(UPPER_ARM + HAND_GRIP - .0001)
            const arm = poolArmPose(origin, pose.armTargets[side])
            const shoulder = new Group()
            shoulder.position.copy(origin); shoulder.rotation.copy(arm.shoulder); torso.add(shoulder)
            const elbow = new Group()
            elbow.position.y = -UPPER_ARM; elbow.rotation.x = arm.elbow; shoulder.add(elbow)
            root.updateMatrixWorld(true)
            const wrist = elbow.localToWorld(new Vector3(0, -HAND_GRIP, 0))
            expect(wrist.distanceTo(pose.hands[side])).toBeLessThan(1e-9)
          }
          expect(Math.abs(pose.torsoLocal.x)).toBeLessThan(.4)
          expect(Math.abs(pose.torsoLocal.z)).toBeLessThan(.45)
        }
      }
    }
  }
})

test('the bridge is planted, the rear hand follows the cue, and fine aim does not twist the feet', () => {
  const player = { x: POOL_X + aim.x, y: 0, z: POOL_Z + aim.z + 1.7 }
  const rest = poolPose(aim, player)
  const pull = poolPose(aim, player, .2)
  expect(rest.hands[0].distanceTo(pull.hands[0])).toBe(0)
  expect(pull.hands[1].z - rest.hands[1].z).toBeCloseTo(.2)
  expect(rest.hands[0].y).toBeCloseTo(CUE_HEIGHT - .017)
  const rotated = poolPose({ ...aim, angle: AIM_SWEEP }, player)
  expect(rotated.rootRotation.angleTo(rest.rootRotation)).toBeLessThan(1e-9)
  expect(rotated.torsoLocal.distanceTo(rest.torsoLocal)).toBeLessThan(1e-9)
  expect(new Euler().setFromQuaternion(rotated.torsoRotation).x).toBeCloseTo(-.26)
})
