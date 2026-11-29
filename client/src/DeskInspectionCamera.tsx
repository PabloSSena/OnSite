import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useDeskEditing } from './deskEditing'
import { desks } from './world'

// A temporary inspection pose in the live room, not a player teleport or orbit mode.
// Fit the entire desk into the rectangle left clear by the inspector and the HUD.
export default function DeskInspectionCamera() {
  const desk = useDeskEditing(s => s.desk)
  const { camera, gl, size } = useThree()
  const pose = useRef<THREE.PerspectiveCamera | null>(null)

  useLayoutEffect(() => {
    if (desk === null || !(camera instanceof THREE.PerspectiveCamera)) return
    const panel = document.querySelector('.desk-touch-panel')
    if (!panel) return
    const fit = () => {
      const view = gl.domElement.getBoundingClientRect()
      const rect = panel.getBoundingClientRect()
      const mobile = rect.width > view.width * 0.8
      const left = 24, top = 72
      const right = mobile ? view.width - 24 : rect.left - view.left - 24
      const bottom = mobile ? rect.top - view.top - 20 : view.height - 110
      const cx = (left + right) / 2, cy = (top + bottom) / 2
      const [x, z] = desks[desk]
      const preview = camera.clone()
      preview.aspect = view.width / view.height
      preview.setViewOffset(view.width, view.height, view.width / 2 - cx, view.height / 2 - cy, view.width, view.height)
      const corners = [-1.55, 1.55].flatMap(dx => [0, 2.3].flatMap(y =>
        [-0.85, 1.8].map(dz => new THREE.Vector3(x + dx, y, z + dz))))
      for (let distance = 3.2; distance < 24; distance *= 1.04) {
        preview.position.set(x, 0.95 + distance * 0.65, z + 0.35 + distance)
        preview.lookAt(x, 0.95, z + 0.35)
        preview.updateMatrixWorld()
        const fits = corners.every(corner => {
          const point = corner.clone().project(preview)
          const px = (point.x + 1) * view.width / 2, py = (1 - point.y) * view.height / 2
          return px >= left && px <= right && py >= top && py <= bottom
        })
        if (fits) break
      }
      pose.current = preview
      camera.setViewOffset(view.width, view.height, view.width / 2 - cx, view.height / 2 - cy, view.width, view.height)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(panel)
    return () => {
      observer.disconnect()
      pose.current = null
      camera.clearViewOffset()
    }
  }, [desk, camera, gl, size.width, size.height])

  // Registered after the normal controller, which keeps the actual seated player still.
  useFrame(() => {
    if (desk === null || !pose.current) return
    camera.position.copy(pose.current.position)
    camera.quaternion.copy(pose.current.quaternion)
    camera.updateMatrixWorld()
  })
  return null
}
