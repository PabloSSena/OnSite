import { test, expect } from '@playwright/test'
import { Frustum, Matrix4, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three'
import { createWallMirror } from '../src/Mirror'

test('mirror excludes its backing and wall at frontal and grazing first-person angles', () => {
  const mirror = createWallMirror()
  mirror.position.set(0, 1.6, -15.8)
  mirror.updateMatrixWorld()
  const scene = new Scene()
  // Exercise Reflector's actual camera/clipping calculation without a GPU.
  // Rendering is deliberately a no-op; the resulting frustum is tested below.
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    xr: { enabled: false },
    shadowMap: { autoUpdate: true },
    state: { buffers: { depth: { setMask: () => {} } } },
    render: () => {},
  } as unknown as WebGLRenderer
  const camera = new PerspectiveCamera(55, 1.6, 0.1, 100)
  const frustum = new Frustum()
  const projection = new Matrix4()

  try {
    for (const distance of [0.5, 2, 8]) {
      for (const x of [-15, -10, -5, -2, 0, 2, 5, 10, 15]) {
        camera.position.set(x, 1.4, -15.8 + distance)
        camera.lookAt(mirror.position)
        camera.updateMatrixWorld()
        mirror.onBeforeRender(renderer, scene, camera, mirror.geometry, mirror.material, null!)
        projection.multiplyMatrices(mirror.camera.projectionMatrix, mirror.camera.matrixWorldInverse)
        frustum.setFromProjectionMatrix(projection)
        const view = `x=${x}, distance=${distance}`
        // Backing's front face is 0.01 m behind the reflective surface.
        for (const behind of [0.01, 0.05]) {
          expect(frustum.containsPoint(new Vector3(0, 1.6, -15.8 - behind)), view).toBe(false)
        }
        expect(frustum.containsPoint(new Vector3(0, 1.6, -15.7)), view).toBe(true)
      }
    }
  } finally {
    mirror.dispose()
    mirror.geometry.dispose()
  }
})
