import type { Appearance } from './appearance'

type Vector = [number, number, number]

// Fitted head-local shapes stay in the avatar's existing mirror/first-person layers.
export default function AvatarHair({ style, color, hat }: {
  style: Appearance['hair']; color: string; hat: Appearance['hat']
}) {
  if (style === 'none') return null
  const uncovered = hat === 'none' || hat === 'feather'
  const material = <meshStandardMaterial color={color} roughness={1} />
  const lock = (key: string | number, position: Vector, scale: Vector, tilt = 0) =>
    <mesh key={key} position={position} scale={scale} rotation={[0, 0, tilt]} castShadow>
      <sphereGeometry args={[1, 12, 8]} />
      {material}
    </mesh>
  const long = style === 'long'

  return <group name={`hair-${style}`}>
    <mesh position={[0, 0.025, 0]} scale={[1.05, style === 'buzz' ? 0.91 : 1, 0.98]} castShadow>
      <sphereGeometry args={[0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      {material}
    </mesh>
    {uncovered && <>
      {style === 'short' && [-1, 0, 1].map(side =>
        <mesh key={side} position={[side * 0.085, 0.19, -0.12]} rotation={[0.15, 0, side * -0.2]} castShadow>
          <boxGeometry args={[0.075, 0.09, 0.1]} />
          {material}
        </mesh>)}
      {style === 'side-part' && <>
        {lock('sweep', [-0.065, 0.19, -0.10], [0.18, 0.085, 0.14], -0.22)}
        {lock('part', [0.145, 0.17, -0.09], [0.065, 0.075, 0.13], 0.2)}
      </>}
      {style === 'quiff' && [-1, 0, 1].map(side =>
        lock(side, [side * 0.075, 0.245 - side * 0.025, -0.10], [0.075, 0.115, 0.13], -0.3))}
      {(style === 'curly' || style === 'afro') && <>
        {/* Staggered rings give curls a distinct silhouette without per-frame work. */}
        {[0, 1, 2].flatMap(ring => Array.from({ length: ring === 2 ? 5 : 10 }, (_, i) => {
          const angle = i * Math.PI * 2 / (ring === 2 ? 5 : 10) + ring * 0.3
          const afro = style === 'afro'
          const radius = (ring === 2 ? 0.09 : 0.21) * (afro ? 1.2 : 1)
          return lock(`${ring}-${i}`,
            [Math.cos(angle) * radius, 0.10 + ring * 0.085, Math.sin(angle) * radius],
            afro ? [0.11, 0.115, 0.11] : [0.065, 0.07, 0.065])
        }))}
      </>}
      {style === 'bun' && lock('bun', [0, 0.26, 0.17], [0.12, 0.12, 0.12])}
    </>}
    {(style === 'bob' || long) && <>
      {[-1, 1].map(side => <mesh key={side}
        position={[side * 0.205, long ? -0.14 : -0.025, 0.015]} castShadow>
        <capsuleGeometry args={[0.07, long ? 0.40 : 0.18, 4, 12]} />
        {material}
      </mesh>)}
      <mesh position={[0, long ? -0.13 : -0.025, 0.17]} castShadow>
        <boxGeometry args={[0.34, long ? 0.50 : 0.28, 0.1]} />
        {material}
      </mesh>
    </>}
    {style === 'ponytail' && <>
      {lock('tail', [0, -0.13, 0.29], [0.09, 0.26, 0.09], -0.12)}
      <mesh position={[0, 0.045, 0.27]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.068, 0.015, 6, 12]} />
        <meshStandardMaterial color="#25333e" roughness={1} />
      </mesh>
    </>}
    {style === 'braids' && [-1, 1].map(side => <group key={side}>
      {Array.from({ length: 6 }, (_, i) =>
        lock(i, [side * (0.22 + (i % 2) * 0.018), 0.015 - i * 0.065, 0.06],
          [0.055 - i * 0.003, 0.055, 0.055 - i * 0.003], side * 0.25))}
      <mesh position={[side * 0.23, -0.33, 0.06]} castShadow>
        <cylinderGeometry args={[0.033, 0.033, 0.025, 10]} />
        <meshStandardMaterial color="#25333e" roughness={1} />
      </mesh>
    </group>)}
  </group>
}
