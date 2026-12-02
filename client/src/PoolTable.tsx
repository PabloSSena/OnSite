import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { BALL_RADIUS, cueReach, POOL_FELT_Y, POOL_X, POOL_Z, ballColors, setPoolAim, usePool } from './pool'
import PoolCue from './PoolCue'
import { localPlayer, useNetwork } from './network'
import { poolStrokeOffset, visiblePoolCue } from './poolMotion'
import { CUE_HEIGHT, CUE_ORIGIN, poolPose, poolVisual } from './poolPose'

function Block({ position, size, color }: {
  position: [number, number, number]; size: [number, number, number]; color: string
}) {
  return <mesh position={position} castShadow receiveShadow>
    <boxGeometry args={size} /><meshStandardMaterial color={color} roughness={.65} />
  </mesh>
}

function Ball({ n }: { n: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const initialized = useRef(false)
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256; canvas.height = 128
    const ctx = canvas.getContext('2d')!
    const color = ballColors[n > 8 ? n - 8 : n]
    ctx.fillStyle = n > 8 ? '#fff2dc' : color
    ctx.fillRect(0, 0, 256, 128)
    if (n > 8) { ctx.fillStyle = color; ctx.fillRect(0, 38, 256, 52) }
    if (n) for (const x of [64, 192]) {
      ctx.fillStyle = '#fff8e9'; ctx.beginPath(); ctx.arc(x, 64, 17, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#15221b'; ctx.font = 'bold 23px sans-serif'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), x, 65)
    }
    const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [n])
  useEffect(() => () => texture.dispose(), [texture])
  useFrame((_, dt) => {
    if (!ref.current) return
    const target = usePool.getState().game?.balls.find(b => b.n === n)
    if (!target) { ref.current.visible = false; initialized.current = false; return }
    ref.current.visible = !target.pocketed
    const p = ref.current.position
    if (!initialized.current) { p.set(target.x, POOL_FELT_Y + BALL_RADIUS + .005, target.z); initialized.current = true }
    const factor = 1 - Math.exp(-30 * Math.min(dt, .1))
    p.x += (target.x - p.x) * factor
    p.z += (target.z - p.z) * factor
  })
  return <mesh ref={ref} position={[0, POOL_FELT_Y + BALL_RADIUS + .005, 0]} visible={false} castShadow>
    <sphereGeometry args={[BALL_RADIUS, 24, 16]} />
    <meshStandardMaterial map={texture} roughness={.22} metalness={.03} />
  </mesh>
}

function Cue() {
  const ref = useRef<THREE.Group>(null)
  const stick = useRef<THREE.Group>(null)
  const guide = useRef<THREE.Mesh>(null)
  const hands = useRef<(THREE.Mesh | null)[]>([])
  const id = useNetwork(s => s.id)
  useFrame((_, dt) => {
    if (!ref.current) return
    const { game, open, angle } = usePool.getState()
    let cue = visiblePoolCue(game, id, open, angle)
    if (cue?.player === id && cue.stroke === 0 && !cueReach(localPlayer.x, localPlayer.z, cue)) cue = null
    const wasVisible = ref.current.visible
    ref.current.visible = !!cue
    const actor = cue?.player === id ? localPlayer : cue && useNetwork.getState().players[cue.player]
    if (!cue || !actor) { ref.current.visible = false; poolVisual.pose = null; return }
    ref.current.position.set(cue.x, CUE_HEIGHT, cue.z)
    const target = -cue.angle
    const delta = Math.atan2(Math.sin(target - ref.current.rotation.y), Math.cos(target - ref.current.rotation.y))
    ref.current.rotation.y += wasVisible ? delta * (1 - Math.exp(-25 * Math.min(dt, .1))) : delta
    if (stick.current) {
      const targetZ = CUE_ORIGIN + poolStrokeOffset(cue.stroke, cue.power)
      stick.current.position.z += (targetZ - stick.current.position.z) *
        (wasVisible ? 1 - Math.exp(-35 * Math.min(dt, .1)) : 1)
    }
    const pose = poolPose({ ...cue, angle: -ref.current.rotation.y }, actor,
      (stick.current?.position.z ?? CUE_ORIGIN) - CUE_ORIGIN)
    poolVisual.pose = pose
    const skin = useNetwork.getState().players[cue.player]?.appearance.skin ?? '#efc9a9'
    hands.current.forEach((hand, i) => {
      if (!hand) return
      hand.position.set(i === 0 ? -.025 : 0, i === 0 ? -.017 : -.005,
        i === 0 ? pose.bridge : pose.rear + pose.stroke)
      ;(hand.material as THREE.MeshStandardMaterial).color.set(skin)
    })
    if (guide.current) guide.current.visible = cue.player === id && open && cue.stroke === 0
  })
  return <group ref={ref} visible={false}>
    <group ref={stick} position={[0, 0, CUE_ORIGIN]} rotation={[-Math.PI / 2, 0, 0]}><PoolCue /></group>
    {[0, 1].map(i => <mesh key={i} ref={node => { hands.current[i] = node }} castShadow>
      <sphereGeometry args={[.045, 16, 12]} /><meshStandardMaterial roughness={.9} />
    </mesh>)}
    <mesh ref={guide} position={[0, -.065, -.75]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[.012, 1.4]} /><meshBasicMaterial color="#e3e8b6" transparent opacity={.5} depthWrite={false} />
    </mesh>
  </group>
}

function Placement() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const { game, open, placement } = usePool.getState()
    const id = useNetwork.getState().id
    ref.current.visible = !!(open && game?.ballInHand && game.players[game.turn] === id)
    ref.current.position.set(placement.x, POOL_FELT_Y + BALL_RADIUS + .005, placement.z)
  })
  return <mesh ref={ref} visible={false}>
    <sphereGeometry args={[BALL_RADIUS, 24, 16]} />
    <meshStandardMaterial color="#fff2dc" transparent opacity={.5} />
  </mesh>
}

const PoolTable = memo(function PoolTable() {
  const pointAtFelt = (event: ThreeEvent<PointerEvent>) => {
    const { game, open } = usePool.getState()
    if (!open || game?.phase !== 'aiming' || game.players[game.turn] !== useNetwork.getState().id) return
    event.stopPropagation()
    const x = event.point.x - POOL_X, z = event.point.z - POOL_Z
    if (game.ballInHand) {
      usePool.setState({ placement: { x: Math.max(-1.03, Math.min(1.03, x)), z: Math.max(-2.13, Math.min(2.13, z)) } })
    } else {
      const cue = game.balls[0]
      if (Math.hypot(x - cue.x, z - cue.z) > .02) setPoolAim(Math.atan2(x - cue.x, -(z - cue.z)))
    }
  }
  return <group position={[POOL_X, 0, POOL_Z]} name="office-pool-table">
    <Block position={[0, POOL_FELT_Y - .205, 0]} size={[2.6, .4, 4.8]} color="#65432d" />
    <Block position={[0, POOL_FELT_Y - .02, 0]} size={[2.23, .04, 4.43]} color="#37694e" />
    <mesh position={[0, POOL_FELT_Y + .002, 0]} rotation={[-Math.PI / 2, 0, 0]} onPointerDown={pointAtFelt}>
      <planeGeometry args={[2.2, 4.4]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
    {[-1.2, 1.2].map(x => <Block key={x} position={[x, POOL_FELT_Y + .02, 0]} size={[.2, .13, 4.8]} color="#987049" />)}
    {[-2.3, 2.3].map(z => <Block key={z} position={[0, POOL_FELT_Y + .02, z]} size={[2.3, .13, .2]} color="#987049" />)}
    {[-1.125, 1.125].map(x => <Block key={x} position={[x, POOL_FELT_Y + .015, 0]} size={[.05, .055, 4.4]} color="#244e39" />)}
    {[-2.225, 2.225].map(z => <Block key={z} position={[0, POOL_FELT_Y + .015, z]} size={[2.2, .055, .05]} color="#244e39" />)}
    {[-1.1, 1.1].flatMap(x => [-2.2, 0, 2.2].map(z => <mesh key={`${x}:${z}`} position={[x, POOL_FELT_Y + .094, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[.145, 32]} /><meshStandardMaterial color="#101711" roughness={1} />
    </mesh>))}
    {[-1, 1].flatMap(x => [-1.95, 1.95].map(z =>
      <Block key={`${x}:${z}`} position={[x, (POOL_FELT_Y - .305) / 2, z]} size={[.19, POOL_FELT_Y - .305, .19]} color="#59402d" />))}
    {[-1.22, 1.22].flatMap(x => [-1.65, -.9, .9, 1.65].map(z =>
      <mesh key={`${x}:${z}`} position={[x, POOL_FELT_Y + .09, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[.018, 10]} /><meshStandardMaterial color="#e0c99a" />
      </mesh>))}
    <Block position={[0, 2.65, 0]} size={[1.2, .12, 2.8]} color="#4f4632" />
    <mesh position={[0, 2.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1.05, 2.6]} /><meshStandardMaterial color="#ffe2a1" emissive="#ffe2a1" emissiveIntensity={1.5} />
    </mesh>
    <pointLight position={[0, 2.35, 0]} color="#ffe0a3" intensity={5} distance={6} decay={2} />
    {Array.from({ length: 16 }, (_, n) => <Ball key={n} n={n} />)}
    <Cue />
    <Placement />
  </group>
})
export default PoolTable
