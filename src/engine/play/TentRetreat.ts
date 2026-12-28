import * as THREE from 'three'
import type { PuppetId, TentPose } from '../../store/gameStore'
import type { CameraTargetOutput } from '../CameraRig'

const TEX = 192
const SCALE = 2

/** Hand-shadow animals, drawn soft at the edges the way a lantern throws them. Two frames each, so they move. */
const SHAPES: Record<PuppetId, (c: CanvasRenderingContext2D, open: number) => void> = {
  rabbit(c, o) {
    blob(c, 92, 128, 40, 30, 0)
    blob(c, 128, 96, 25, 23, 0)
    blob(c, 128 - o * 6, 54, 8, 32, -0.18 - o * 0.2)
    blob(c, 146 + o * 6, 56, 8, 31, 0.24 + o * 0.22)
    blob(c, 54, 122, 11, 10, 0)
    blob(c, 112, 154, 24, 8, 0)
    eye(c, 137, 92)
  },
  bird(c, o) {
    blob(c, 96, 110, 26, 14, 0)
    blob(c, 124, 100, 13, 12, 0)
    poly(c, [[134, 97], [152, 102], [134, 107]])
    const lift = 58 - o * 52
    poly(c, [[88, 104], [54, 104 - lift], [18, 96 - lift * 0.6], [48, 112 - lift * 0.35], [82, 120]])
    poly(c, [[100, 102], [112, 96 - lift], [146, 66 - lift * 0.55], [128, 98 - lift * 0.3], [112, 116]])
    poly(c, [[74, 108], [42, 118], [46, 128], [76, 118]])
    eye(c, 127, 98)
  },
  fox(c, o) {
    blob(c, 88, 124, 38, 20, 0)
    poly(c, [[108, 118], [118, 74], [128, 88], [142, 72], [146, 98], [172, 112 + o * 5], [150, 122], [122, 132]])
    blob(c, 40, 104 - o * 8, 13, 30, -0.7 - o * 0.2)
    for (const x of [64, 80, 104, 116]) poly(c, [[x, 132], [x + 9, 132], [x + 7, 164], [x + 1, 164]])
    eye(c, 142, 100)
  },
  snail(c, o) {
    blob(c, 88, 104, 38, 36, 0)
    poly(c, [[36, 142], [132 + o * 10, 138], [158 + o * 10, 116], [150 + o * 10, 104], [128, 122], [40, 130]])
    line(c, 148 + o * 10, 110, 142 + o * 12, 76, 4)
    line(c, 156 + o * 10, 110, 164 + o * 12, 78, 4)
    blob(c, 142 + o * 12, 74, 5, 5, 0)
    blob(c, 164 + o * 12, 76, 5, 5, 0)
    c.globalCompositeOperation = 'destination-out'
    c.lineWidth = 5
    c.beginPath()
    for (let a = 0; a < 14; a += 0.2) c.lineTo(88 + Math.cos(a) * (4 + a * 2), 104 + Math.sin(a) * (4 + a * 2))
    c.stroke()
    c.globalCompositeOperation = 'source-over'
  },
  whale(c, o) {
    blob(c, 92, 116, 56, 32, 0)
    poly(c, [[42, 112], [18, 84 - o * 10], [12, 98 - o * 8], [6, 82 - o * 10], [14, 118], [44, 128]])
    blob(c, 104, 146 + o * 4, 9, 20, 0.7 - o * 0.4)
    for (const [dx, h] of [[-14, 24], [0, 34], [14, 24]]) line(c, 112, 80, 112 + dx * (0.7 + o * 0.5), 80 - h * (0.6 + o * 0.5), 5)
    eye(c, 128, 110)
  },
}

function blob(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot: number): void {
  c.beginPath()
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  c.fill()
}
function poly(c: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
  c.lineWidth = 6
  c.lineJoin = 'round'
  c.stroke()
}
function line(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number): void {
  c.lineWidth = w
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.stroke()
}
function eye(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.globalCompositeOperation = 'destination-out'
  blob(c, x, y, 3.4, 3.4, 0)
  c.globalCompositeOperation = 'source-over'
}

function drawPuppet(id: PuppetId, open: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TEX * SCALE
  const c = canvas.getContext('2d') as CanvasRenderingContext2D
  c.scale(SCALE, SCALE)
  c.fillStyle = c.strokeStyle = '#fff'
  SHAPES[id](c, open)
  // Many faint copies on a small ring blur the outline in every browser (canvas filters don't exist in older Safari)
  const soft = document.createElement('canvas')
  soft.width = soft.height = 256
  const s = soft.getContext('2d') as CanvasRenderingContext2D
  s.imageSmoothingQuality = 'high'
  s.globalCompositeOperation = 'lighter'
  const copies = 25
  s.globalAlpha = 1 / copies
  for (let i = 0; i < copies; i++) {
    const r = Math.sqrt(i / copies) * 5
    s.drawImage(canvas, Math.cos(i * 2.4) * r, Math.sin(i * 2.4) * r, 256, 256)
  }
  return new THREE.CanvasTexture(soft)
}

/** Everything that happens inside the tent: where to look from, and shadows on the canvas. */
export class TentRetreat {
  private readonly puppet: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private readonly frames = new Map<PuppetId, [THREE.Texture, THREE.Texture]>()
  private readonly spot = new THREE.Vector2(0, 0)
  private readonly goal = new THREE.Vector2(0, 0)
  private flapping = 0
  private fade = 0

  constructor() {
    this.puppet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      new THREE.MeshBasicMaterial({ color: '#1c0d05', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    )
    // Lies against the sloping back wall
    this.puppet.rotation.x = 0.82
    this.puppet.renderOrder = 4
    this.puppet.visible = false
  }

  /** Camera for a pose. `look` is the direction the player is currently dragging toward. */
  public shot(pose: TentPose, tent: { pos: THREE.Vector3; rotY: number }, look: THREE.Vector3, elapsed: number): CameraTargetOutput | null {
    const breathe = Math.sin(elapsed * 0.9) * 0.006
    const at = (x: number, y: number, z: number) => {
      const c = Math.cos(tent.rotY)
      const s = Math.sin(tent.rotY)
      return new THREE.Vector3(tent.pos.x + x * c + z * s, tent.pos.y + y, tent.pos.z - x * s + z * c)
    }
    if (pose === 'lie') {
      const eye = at(0, 0.46 + breathe, -0.98)
      return { position: eye, lookAt: eye.clone().addScaledVector(look, 6), fov: 74 }
    }
    if (pose === 'read') {
      const eye = at(0.12, 0.78 + breathe, -0.86)
      return { position: eye, lookAt: eye.clone().addScaledVector(look, 6), fov: 64 }
    }
    if (pose === 'shadow') {
      return { position: at(0, 0.82 + breathe, 0.86), lookAt: at(0, 0.98, -1.2), fov: 62 }
    }
    return null
  }

  /** @param ndc finger position on screen, moving the shadow across the wall */
  public moveShadow(ndc: THREE.Vector2): void {
    this.goal.set(THREE.MathUtils.clamp(ndc.x * 0.75, -0.62, 0.62), THREE.MathUtils.clamp(ndc.y * 0.5, -0.32, 0.4))
    this.flapping = 1.2
  }

  public update(dt: number, elapsed: number, tentRoot: THREE.Object3D | null, id: PuppetId | null): void {
    const p = this.puppet
    if (tentRoot && id && p.parent !== tentRoot) tentRoot.add(p)
    this.fade = THREE.MathUtils.lerp(this.fade, tentRoot && id ? 1 : 0, Math.min(1, dt * 5))
    p.visible = this.fade > 0.02 && !!p.parent
    if (!p.visible) {
      if (!tentRoot) p.removeFromParent()
      return
    }
    if (id) {
      let pair = this.frames.get(id)
      if (!pair) {
        pair = [drawPuppet(id, 0), drawPuppet(id, 1)]
        this.frames.set(id, pair)
      }
      this.flapping = Math.max(0, this.flapping - dt)
      const beat = Math.sin(elapsed * (this.flapping > 0 ? 9 : 2.6)) > 0 ? 1 : 0
      if (p.material.alphaMap !== pair[beat]) {
        const first = p.material.alphaMap === null
        p.material.alphaMap = pair[beat]
        if (first) p.material.needsUpdate = true
      }
    }
    this.spot.lerp(this.goal, 1 - Math.exp(-6 * dt))
    const up = this.spot.y
    p.position.set(this.spot.x, 1.02 + up * 0.7, -1.1 + up * 0.78)
    p.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.02)
    p.material.opacity = this.fade * (0.62 + Math.sin(elapsed * 5.1) * 0.03)
  }

  /** Call before the tent itself is thrown away. */
  public detach(): void {
    this.puppet.removeFromParent()
  }

  public dispose(): void {
    this.detach()
    this.puppet.geometry.dispose()
    this.puppet.material.dispose()
    for (const [a, b] of this.frames.values()) {
      a.dispose()
      b.dispose()
    }
  }
}
