import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Glide, Strokes, reachArm } from '../engine/body/gather'
import type { Leg } from '../engine/body/motion'

const at = (x: number, y = 1.5, z = 1) => new THREE.Vector3(x, y, z)

describe('gathering', () => {
  it('goes out once and comes back for one press', () => {
    const s = new Strokes()
    s.ask(at(1), false)
    const outs = Array.from({ length: 40 }, () => (s.update(1 / 60), s.out))
    expect(Math.max(...outs)).toBe(1)
    expect(outs.at(-1)).toBe(0)
    expect(s.busy).toBe(false)
  })

  it('keeps sweeping out and back however fast it is pressed', () => {
    const s = new Strokes()
    let peaks = 0
    let up = false
    let jump = 0
    let last = 0
    for (let i = 0; i < 180; i++) {
      if (i % 3 === 0) s.ask(at(i % 2 ? 1 : -1), false)
      s.update(1 / 60)
      jump = Math.max(jump, Math.abs(s.out - last))
      last = s.out
      if (!up && s.out > 0.95) {
        up = true
        peaks++
      }
      if (up && s.out < 0.1) up = false
    }
    expect(peaks).toBeGreaterThanOrEqual(8)
    expect(jump).toBeLessThan(0.35)
  })

  it('takes the latest wish next and settles when the thumb rests', () => {
    const s = new Strokes()
    for (const x of [1, 2, 3]) s.ask(at(x), false)
    for (let i = 0; i < 24; i++) s.update(1 / 60)
    expect(s.aim.x).toBe(3)
    for (let i = 0; i < 200; i++) s.update(1 / 60)
    expect(s.carrying).toBe(false)
  })

  it('puts the wrist where it is asked, all around the front', () => {
    const hip = new THREE.Group()
    const knee = new THREE.Group()
    const foot = new THREE.Group()
    knee.position.y = -0.235
    foot.position.y = -0.215
    hip.add(knee.add(foot))
    const arm: Leg = { hip, knee, foot, upper: 0.235, lower: 0.215, bend: -1, rest: new THREE.Vector3(), phase: 0 }
    for (const p of [at(0.1, -0.2, 0.3), at(0, 0.35, 0.2), at(-0.2, 0, 0.3), at(0.3, 0.2, 0.1), at(0, 0, 0.4)]) {
      hip.quaternion.identity()
      knee.rotation.set(0, 0, 0)
      reachArm(arm, p, 1, 1)
      hip.updateMatrixWorld(true)
      expect(foot.getWorldPosition(new THREE.Vector3()).distanceTo(p)).toBeLessThan(1e-3)
    }
  })

  it('glides without overshooting, on slow phones too', () => {
    for (const dt of [1 / 120, 1 / 20]) {
      const g = new Glide()
      const goal = at(1, 0, 0)
      for (let t = 0; t < 1; t += dt) {
        g.follow(goal, 40, dt)
        expect(g.at.x).toBeLessThanOrEqual(1.0001)
      }
      expect(g.at.distanceTo(goal)).toBeLessThan(0.001)
    }
  })
})
