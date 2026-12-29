import { antarcticaBiome } from './antarctica.biome'
import { beachBiome } from './beach.biome'
import { canyonBiome } from './canyon.biome'
import { cloudSeaBiome } from './cloudSea.biome'
import { mountainBiome } from './mountain.biome'
import { sakuraBiome } from './sakura.biome'
import { spaceBiome } from './space.biome'
import type { BiomePlugin } from './types'

export interface UpcomingBiomePreview {
  id: string
  name: string
  subtitle: string
  category: 'fantasy'
  badgeLabel: string
  description: string
  accentColor: string
}

export const UPCOMING_BIOME_SLOTS: UpcomingBiomePreview[] = [
  {
    id: 'crystal-cavern',
    name: '지하 반딧불 수정동굴',
    subtitle: 'Luminous Crystal Grotto',
    category: 'fantasy',
    badgeLabel: '확장 예정 · 지하',
    description: '푸른 수정 기둥과 잔잔한 지하 호수, 천장에 별처럼 박힌 발광 이끼 아래의 신비로운 동굴 캠핑장.',
    accentColor: '#56c4d6',
  },
]

class BiomeRegistryImpl {
  private readonly plugins = new Map<string, BiomePlugin>()

  constructor(initial: BiomePlugin[]) {
    initial.forEach((p) => this.register(p))
  }

  public register(plugin: BiomePlugin): void {
    this.plugins.set(plugin.id, plugin)
  }

  public get(id: string): BiomePlugin {
    const found = this.plugins.get(id)
    if (found) return found
    return mountainBiome
  }

  public has(id: string): boolean {
    return this.plugins.has(id)
  }

  public listAll(): BiomePlugin[] {
    return Array.from(this.plugins.values())
  }
}

export const BiomeRegistry = new BiomeRegistryImpl([
  mountainBiome,
  beachBiome,
  canyonBiome,
  sakuraBiome,
  cloudSeaBiome,
  antarcticaBiome,
  spaceBiome,
])
