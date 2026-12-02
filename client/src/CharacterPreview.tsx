import { Canvas, useFrame } from '@react-three/fiber'
import { useId, useRef, type PointerEvent, type RefObject } from 'react'
import type { Group } from 'three'
import Avatar from './Avatar'
import type { Appearance } from './appearance'
import { useI18n } from './i18n'

type Rotation = { angle: number; pointer: number | null; lastX: number; resumeAt: number }

function Turntable({ appearance, rotation }: { appearance: Appearance; rotation: RefObject<Rotation> }) {
  const group = useRef<Group>(null!)
  useFrame((_, dt) => {
    const state = rotation.current
    if (state.pointer === null && performance.now() >= state.resumeAt) {
      state.angle += Math.min(dt, 0.05) * 0.35
    }
    group.current.rotation.y = state.angle
  })
  return <group ref={group}>
    <Avatar preview player={{
      id: 'preview', name: 'You', color: appearance.topColor, appearance,
      x: 0, y: 0, z: 0, rotation: 0, animation: 'idle',
      punch: 0, punchLeft: 0, speaking: 0, voice: false, camera: false, holding: 'none', drink: 0,
    }} />
  </group>
}

export default function CharacterPreview({ appearance }: { appearance: Appearance }) {
  const { t } = useI18n()
  const hintId = useId()
  const rotation = useRef<Rotation>({ angle: 0, pointer: null, lastX: 0, resumeAt: 0 })
  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (rotation.current.pointer !== event.pointerId) return
    rotation.current.pointer = null
    rotation.current.resumeAt = performance.now() + 3000
    delete event.currentTarget.dataset.dragging
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }
  return <div className="character-preview" role="group" aria-label={t('Rotating character preview')}
    aria-describedby={hintId} tabIndex={0}
    onPointerDown={event => {
      if (event.button !== 0 || rotation.current.pointer !== null) return
      event.preventDefault()
      event.currentTarget.focus({ preventScroll: true })
      event.currentTarget.setPointerCapture(event.pointerId)
      rotation.current.pointer = event.pointerId
      rotation.current.lastX = event.clientX
      event.currentTarget.dataset.dragging = 'true'
    }}
    onPointerMove={event => {
      if (rotation.current.pointer !== event.pointerId) return
      rotation.current.angle += (event.clientX - rotation.current.lastX) * 0.01
      rotation.current.lastX = event.clientX
    }}
    onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
    onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      rotation.current.angle += event.key === 'ArrowLeft' ? -Math.PI / 12 : Math.PI / 12
      rotation.current.resumeAt = performance.now() + 3000
    }}>
    <Canvas dpr={1} camera={{ position: [0, 1, -3.2], fov: 38 }}
      onCreated={({ camera }) => { camera.lookAt(0, 0.85, 0) }}>
      <hemisphereLight args={['#fff4da', '#708565', 2.5]} />
      <directionalLight position={[-3, 5, -4]} intensity={2} />
      <Turntable appearance={appearance} rotation={rotation} />
    </Canvas>
    <span className="character-preview-hint" id={hintId}>{t('Drag to rotate · ← → keys')}</span>
  </div>
}
