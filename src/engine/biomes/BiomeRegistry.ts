import { antarcticaBiome } from './antarctica.biome'
import { beachBiome } from './beach.biome'
import { cloudSeaBiome } from './cloudSea.biome'
import { mountainBiome } from './mountain.biome'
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
    id: 'sakura-moon',
    name: '벚꽃 달빛 언덕',
    subtitle: 'Blossom Moonlit Ridge',
    category: 'fantasy',
    badgeLabel: '확장 예정 · 시즌',
    description: '분홍빛 벚꽃 잎이 눈처럼 흩날리는 보름달 언덕 위의 낭만적인 확장 캠핑장.',
    accentColor: '#e69ab8',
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
  cloudSeaBiome,
  antarcticaBiome,
  spaceBiome,
])
