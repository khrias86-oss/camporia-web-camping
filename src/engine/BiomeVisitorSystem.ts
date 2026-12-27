import * as THREE from 'three'
import { disposeObjectTree } from './biomes/paletteHelper'

export interface VisitorProfile {
  biomeId: string
  id: string
  name: string
  species: string
  emoji: string
  arrivalToast: string
  greetings: string[]
  treatLabel: string
  treatReply: string
  chatReply: string
  journalMemory: string
}

export const VISITOR_BY_BIOME: Record<string, VisitorProfile> = {
  mountain: {
    biomeId: 'mountain',
    id: 'fox_tori',
    name: '토리',
    species: '아기 붉은 여우',
    emoji: '🦊',
    arrivalToast: '🦊 숲속에서 아기 여우 토리가 캠핑장으로 다가왔어요! 클릭해서 말을 걸어보세요',
    greetings: [
      '킁킁… 혹시 방금 모닥불 피웠어? 솔숲 너머까지 따뜻한 냄새가 났어!',
      '불멍은 나도 제일 좋아해. 잠깐 네 옆에서 같이 쉬어도 될까?',
    ],
    treatLabel: '구운 마시멜로 나눠주기',
    treatReply: '와아, 달콤하고 따뜻해! 답례로 오늘 밤 반딧불이 제일 예쁜 자리를 알려줄게 ✨',
    chatReply: '바람에 흔들리는 소나무 소리 들리지? 숲은 언제나 천천히 쉬어가도 괜찮대.',
    journalMemory: '🦊 솔숲 캠핑장에 찾아온 아기 여우 토리와 모닥불 옆에서 따뜻한 시간을 보냈다.',
  },
  beach: {
    biomeId: 'beach',
    id: 'turtle_coco',
    name: '코코',
    species: '아기 바다거북',
    emoji: '🐢',
    arrivalToast: '🐢 파도를 타고 아기 바다거북 코코가 해변으로 올라왔어요! 클릭해서 인사해 보세요',
    greetings: [
      '파도 소리가 너무 잔잔해서 잠시 모래사장으로 올라와 봤어.',
      '저 멀리 등대 불빛이랑 바다 윤슬, 오늘 유난히 반짝이지 않아?',
    ],
    treatLabel: '반짝이는 조개 선물 받기',
    treatReply: '헤헤, 파도가 데려온 분홍 조개껍데기야! 네 캠핑 일지에 소중히 간직해 줘 🐚',
    chatReply: '바다는 밀려왔다 빠지기를 반복하면서 하루의 걱정도 함께 쓸어가 준대.',
    journalMemory: '🐢 노을 해변으로 올라온 아기 바다거북 코코와 파도 소리를 함께 들었다.',
  },
  'cloud-sea': {
    biomeId: 'cloud-sea',
    id: 'sheep_mungge',
    name: '뭉게',
    species: '하얀 구름양',
    emoji: '🐑',
    arrivalToast: '🐑 구름 너머에서 하얀 구름양 뭉게가 둥실 다가왔어요! 클릭해서 말을 걸어보세요',
    greetings: [
      '메에~ 구름 위까지 텐트를 들고 온 여행자는 정말 오랜만이야!',
      '발밑이 푹신하지? 여기선 아무것도 서두르지 않아도 돼.',
    ],
    treatLabel: '구름 솜사탕 쓰다듬기',
    treatReply: '몽실몽실 기분 좋아! 무지개 너머 바람이 네 작은 소원을 잘 전해줄 거야 🌈',
    chatReply: '구름 위에서 듣는 풍경 소리는 지상의 시계를 잠시 멈춰준대.',
    journalMemory: '🐑 구름 위 천공 캠프에서 하얀 구름양 뭉게를 쓰다듬으며 무지개를 바라봤다.',
  },
  antarctica: {
    biomeId: 'antarctica',
    id: 'penguin_popo',
    name: '포포',
    species: '호기심 많은 아기 펭귄',
    emoji: '🐧',
    arrivalToast: '🐧 빙하 너머에서 아기 펭귄 포포가 뒤뚱뒤뚱 찾아왔어요! 클릭해서 인사해 보세요',
    greetings: [
      '뒤뚱뒤뚱… 와! 이 주황색 불꽃 엄청 따뜻하다! 오로라만큼 예뻐!',
      '밤하늘에 에메랄드 오로라가 춤출 때, 같이 고개 들어 올려다보자!',
    ],
    treatLabel: '따뜻한 코코아 향기 나누기',
    treatReply: '우와아, 부리가 훈훈해졌어! 고마워서 펭귄 댄스 한 바퀴 보여줄게 ❄️',
    chatReply: '남극은 차갑지만, 모닥불 하나와 좋은 친구가 있으면 세상에서 제일 포근한 곳이야.',
    journalMemory: '🐧 남극 오로라 아래 찾아온 아기 펭귄 포포와 빙하 너머 밤하늘을 올려다봤다.',
  },
  space: {
    biomeId: 'space',
    id: 'rabbit_luna',
    name: '루나',
    species: '우주 헬멧 달토끼',
    emoji: '🐰',
    arrivalToast: '🐰 달 분화구 너머에서 하얀 달토끼 루나가 깡총 찾아왔어요! 클릭해서 인사해 보세요',
    greetings: [
      '깡총~ 저기 하늘에 떠 있는 푸른 지구에서 캠핑 온 거야? 지구 정말 예쁘지!',
      '달에서는 무거운 걱정도 1/6로 가벼워진대. 오늘은 아무 생각 말고 푹 쉬어가!',
    ],
    treatLabel: '달콤한 별떡 간식 나누기',
    treatReply: '오물오물… 방아 찧어 만든 별떡보다 맛있어! 답례로 지구별에 행운을 빌어줄게 🌕✨',
    chatReply: '하늘의 푸른 지구를 바라보고 있으면, 먼 곳의 소중한 사람들도 늘 가까이에 있는 기분이 들어.',
    journalMemory: '🐰 푸른 지구가 떠 있는 달 분화구에서 우주 헬멧 달토끼 루나와 따뜻한 인사를 나눴다.',
  },
}

function buildVisitorMesh(biomeId: string): THREE.Group {
  const root = new THREE.Group()

  if (biomeId === 'mountain') {
    // Adorable Red Fox (Tori)
    const orange = new THREE.MeshStandardMaterial({ color: '#d96932', roughness: 0.85 })
    const cream = new THREE.MeshStandardMaterial({ color: '#f7ead6', roughness: 0.88 })
    const dark = new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.8 })

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.44, 5, 8), orange)
    body.rotation.x = Math.PI / 2
    body.position.set(0, 0.36, 0)
    body.castShadow = true

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), orange)
    head.position.set(0, 0.56, 0.34)
    head.castShadow = true
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), cream)
    snout.rotation.x = Math.PI / 2
    snout.position.set(0, 0.52, 0.54)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), dark)
    nose.position.set(0, 0.53, 0.66)

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), orange)
    earL.position.set(-0.12, 0.78, 0.32)
    const earR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), orange)
    earR.position.set(0.12, 0.78, 0.32)

    const tail = new THREE.Group()
    tail.name = 'visitor_tail'
    tail.position.set(0, 0.38, -0.3)
    const tailBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.32, 4, 8), orange)
    tailBase.rotation.x = -0.8
    tailBase.position.set(0, 0.14, -0.18)
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), cream)
    tailTip.position.set(0, 0.28, -0.34)
    tail.add(tailBase, tailTip)

    for (const [lx, lz] of [[-0.12, 0.18], [0.12, 0.18], [-0.12, -0.18], [0.12, -0.18]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.26, 6), dark)
      leg.position.set(lx, 0.13, lz)
      root.add(leg)
    }
    root.add(body, head, snout, nose, earL, earR, tail)
  } else if (biomeId === 'beach') {
    // Baby Sea Turtle (Coco)
    const shellMat = new THREE.MeshStandardMaterial({ color: '#2f7a62', roughness: 0.75 })
    const skinMat = new THREE.MeshStandardMaterial({ color: '#78b88a', roughness: 0.8 })
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), shellMat)
    shell.scale.set(1.0, 0.65, 1.2)
    shell.position.y = 0.18
    shell.castShadow = true
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat)
    head.position.set(0, 0.26, 0.46)
    head.castShadow = true
    for (const [fx, fz, rz] of [[-0.36, 0.16, 0.3], [0.36, 0.16, -0.3], [-0.28, -0.24, 0.5], [0.28, -0.24, -0.5]]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.16), skinMat)
      fin.position.set(fx, 0.12, fz)
      fin.rotation.y = rz
      root.add(fin)
    }
    root.add(shell, head)
  } else if (biomeId === 'cloud-sea') {
    // Fluffy Cloud Sheep (Mungge)
    const wool = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 })
    const face = new THREE.MeshStandardMaterial({ color: '#f2dfd0', roughness: 0.82 })
    const horn = new THREE.MeshStandardMaterial({ color: '#f2c86b', roughness: 0.5 })
    for (const [x, y, z, r] of [
      [0, 0.5, 0, 0.34],
      [-0.18, 0.52, -0.12, 0.24],
      [0.18, 0.52, -0.12, 0.24],
      [0, 0.58, -0.22, 0.25],
      [0, 0.62, 0.12, 0.24],
    ]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), wool)
      p.position.set(x, y, z)
      p.castShadow = true
      root.add(p)
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), face)
    head.position.set(0, 0.58, 0.36)
    const hL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), horn)
    hL.position.set(-0.11, 0.78, 0.35)
    hL.rotation.z = 0.3
    const hR = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), horn)
    hR.position.set(0.11, 0.78, 0.35)
    hR.rotation.z = -0.3
    root.add(head, hL, hR)
  } else if (biomeId === 'antarctica') {
    // Curious Baby Emperor Penguin (Popo)
    const dark = new THREE.MeshStandardMaterial({ color: '#273444', roughness: 0.8 })
    const white = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.82 })
    const beak = new THREE.MeshStandardMaterial({ color: '#f59c42', roughness: 0.6 })
    const scarf = new THREE.MeshStandardMaterial({ color: '#e0584a', roughness: 0.85 })
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.42, 6, 10), dark)
    body.position.y = 0.46
    body.castShadow = true
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.32, 6, 10), white)
    belly.position.set(0, 0.44, 0.12)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 6), beak)
    nose.rotation.x = Math.PI / 2
    nose.position.set(0, 0.74, 0.26)
    const cozyScarf = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12), scarf)
    cozyScarf.rotation.x = Math.PI / 2
    cozyScarf.position.y = 0.62
    root.add(body, belly, nose, cozyScarf)
  } else {
    // Adorable Moon Rabbit (달토끼 루나) in translucent glass astronaut helmet!
    const fur = new THREE.MeshStandardMaterial({ color: '#f7f9fc', roughness: 0.78 })
    const pinkEar = new THREE.MeshStandardMaterial({ color: '#f5b8c6', roughness: 0.8 })
    const suit = new THREE.MeshStandardMaterial({ color: '#42608a', roughness: 0.62 })
    const collar = new THREE.MeshStandardMaterial({
      color: '#5ce8e0',
      emissive: '#3cd6ce',
      emissiveIntensity: 1.5,
    })
    const glass = new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      transparent: true,
      opacity: 0.28,
      roughness: 0.1,
      metalness: 0.2,
    })
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 6, 10), suit)
    body.position.y = 0.46
    body.castShadow = true
    const fluffyTail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), fur)
    fluffyTail.position.set(0, 0.36, -0.24)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), fur)
    head.position.set(0, 0.84, 0)

    // Long bunny ears!
    const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.28, 4, 8), fur)
    earL.position.set(-0.085, 1.14, 0)
    earL.rotation.z = 0.16
    const earR = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.28, 4, 8), fur)
    earR.position.set(0.085, 1.14, 0)
    earR.rotation.z = -0.16
    const innerL = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.2, 4, 6), pinkEar)
    innerL.position.set(-0.085, 1.14, 0.032)
    innerL.rotation.z = 0.16
    const innerR = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.2, 4, 6), pinkEar)
    innerR.position.set(0.085, 1.14, 0.032)
    innerR.rotation.z = -0.16

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), glass)
    helmet.position.set(0, 0.94, 0)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 6, 16), collar)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.64
    root.add(body, fluffyTail, head, earL, earR, innerL, innerR, helmet, ring)
  }

  // Subtle floating warm beacon diamond above visitor so players notice the friendly guest
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: '#ffe699', transparent: true, opacity: 0.9 })
  )
  marker.name = 'visitor_marker'
  marker.position.y = 1.38
  root.add(marker)

  root.traverse((obj) => {
    obj.userData.visitorId = biomeId
  })

  return root
}

export class BiomeVisitorSystem {
  private readonly scene: THREE.Scene
  private readonly raycaster = new THREE.Raycaster()
  private visitorGroup: THREE.Group | null = null
  private currentBiomeId = ''
  private arrived = false
  private arrivalTimer = 0
  private happyJumpTimer = 0
  private readonly startPos = new THREE.Vector3(12, 0, -10)
  private readonly targetPos = new THREE.Vector3(3.4, 0, 2.2)
  private readonly currentPos = new THREE.Vector3(12, 0, -10)

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  public loadForBiome(biomeId: string, getTerrainHeight: (x: number, z: number) => number): void {
    this.clear()
    this.currentBiomeId = biomeId
    this.arrived = false
    this.arrivalTimer = 0
    this.happyJumpTimer = 0

    this.startPos.set(11.5, getTerrainHeight(11.5, -8.5), -8.5)
    this.targetPos.set(3.4, getTerrainHeight(3.4, 2.1), 2.1)
    this.currentPos.copy(this.startPos)

    this.visitorGroup = buildVisitorMesh(biomeId)
    this.visitorGroup.position.copy(this.currentPos)
    this.scene.add(this.visitorGroup)
  }

  public triggerHappyJump(): void {
    this.happyJumpTimer = 1.1
  }

  public getPosition(): THREE.Vector3 | null {
    return this.visitorGroup ? this.currentPos.clone() : null
  }

  public getProfile(): VisitorProfile {
    return VISITOR_BY_BIOME[this.currentBiomeId] ?? VISITOR_BY_BIOME.mountain
  }

  public pickVisitorAt(ndc: THREE.Vector2, camera: THREE.Camera): VisitorProfile | null {
    if (!this.visitorGroup) return null
    this.raycaster.setFromCamera(ndc, camera)
    const hits = this.raycaster.intersectObject(this.visitorGroup, true)
    if (hits.length > 0) {
      return this.getProfile()
    }
    return null
  }

  public update(
    dt: number,
    elapsed: number,
    hasEnteredWorld: boolean,
    gearCount: number,
    playerPos: THREE.Vector3,
    getTerrainHeight: (x: number, z: number) => number,
    onArrive: (profile: VisitorProfile) => void
  ): void {
    if (!this.visitorGroup || !hasEnteredWorld) return

    this.arrivalTimer += dt
    // Serendipity trigger: approaches gently once player places any gear OR after 7 seconds in camp
    const shouldApproach = gearCount > 0 || this.arrivalTimer > 7

    if (shouldApproach) {
      const dx = this.targetPos.x - this.currentPos.x
      const dz = this.targetPos.z - this.currentPos.z
      const dist = Math.hypot(dx, dz)
      if (dist > 0.25) {
        const speed = 2.4
        this.currentPos.x += (dx / dist) * speed * dt
        this.currentPos.z += (dz / dist) * speed * dt
        this.visitorGroup.rotation.y = Math.atan2(dx, dz)
      } else {
        // Face player gently once arrived
        const px = playerPos.x - this.currentPos.x
        const pz = playerPos.z - this.currentPos.z
        const targetYaw = Math.atan2(px, pz)
        let diff = targetYaw - this.visitorGroup.rotation.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        this.visitorGroup.rotation.y += diff * Math.min(1, dt * 4)

        if (!this.arrived) {
          this.arrived = true
          onArrive(this.getProfile())
        }
      }
    }

    const groundY = getTerrainHeight(this.currentPos.x, this.currentPos.z)
    let hopY = 0
    if (this.happyJumpTimer > 0) {
      this.happyJumpTimer = Math.max(0, this.happyJumpTimer - dt)
      hopY = Math.abs(Math.sin(this.happyJumpTimer * Math.PI * 2.5)) * 0.55
    } else if (this.currentBiomeId === 'space' || this.currentBiomeId === 'cloud-sea') {
      hopY = Math.sin(elapsed * 2.1) * 0.16 + 0.16
    }

    this.currentPos.y = groundY + hopY
    this.visitorGroup.position.copy(this.currentPos)

    // Gentle wag / bob marker
    const marker = this.visitorGroup.getObjectByName('visitor_marker')
    if (marker) {
      marker.position.y = 1.38 + Math.sin(elapsed * 3.2) * 0.1
      marker.rotation.y = elapsed * 1.8
    }
    const tail = this.visitorGroup.getObjectByName('visitor_tail')
    if (tail) {
      tail.rotation.y = Math.sin(elapsed * 6.5) * 0.35
    }
  }

  public clear(): void {
    if (this.visitorGroup) {
      this.scene.remove(this.visitorGroup)
      disposeObjectTree(this.visitorGroup)
      this.visitorGroup = null
    }
  }

  public dispose(): void {
    this.clear()
  }
}
