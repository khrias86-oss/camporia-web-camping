import { antarcticaBiome } from './antarctica.biome'
import { beachBiome } from './beach.biome'
import { cloudSeaBiome } from './cloudSea.biome'
import { mountainBiome } from './mountain.biome'
import type { BiomePlugin } from './types'

/**
 * Coming-soon metadata stub demonstrating future fantasy biome extensibility
 * (e.g., Lunar Crater, Sakura Hill, Bioluminescent Cave).
 */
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
    id: 'lunar-crater',
    name: '달빛 고요의 바다',
    subtitle: 'Lunar Tranquility Camp',
    category: 'fantasy',
    badgeLabel: '확장 예정 · 우주',
    description: '지구가 떠오르는 고요한 달 분화구에서 돔 텐트와 무중력 별빛을 감상하는 미래 확장 맵.',
    accentColor: '#7b879e',
  },
]

class BiomeRegistryImpl {
  private readonly plugins = new Map<string, BiomePlugin>()

  constructor(initial: BiomePlugin[]) {
    initial.forEach((p) => this.register(p))
  }

  /**
   * Register a new real or fantasy biome plugin at runtime without modifying engine internals.
   */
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
])
