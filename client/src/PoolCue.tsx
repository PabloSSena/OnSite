// Grip at the origin, tip along +Y. Reused in the hand and over the table.
export default function PoolCue({ overlay = false }: { overlay?: boolean }) {
  const material = { depthTest: !overlay, depthWrite: !overlay }
  return <group name="pool-cue">
    <mesh position={[0, .4, 0]} castShadow={!overlay} renderOrder={overlay ? 10 : 0}>
      <cylinderGeometry args={[.008, .017, 1.5, 12]} />
      <meshStandardMaterial color="#c8a26e" roughness={.55} {...material} />
    </mesh>
    <mesh position={[0, -.15, 0]} castShadow={!overlay} renderOrder={overlay ? 10 : 0}>
      <cylinderGeometry args={[.017, .018, .36, 12]} />
      <meshStandardMaterial color="#493021" roughness={.85} {...material} />
    </mesh>
    <mesh position={[0, 1.145, 0]} renderOrder={overlay ? 10 : 0}>
      <cylinderGeometry args={[.009, .009, .025, 12]} />
      <meshStandardMaterial color="#7bb7bc" {...material} />
    </mesh>
  </group>
}
