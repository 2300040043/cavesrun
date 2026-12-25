import { getMapConfig, isValidMapId, MAP_CONFIGS } from './mapConfiguration';
import type { MapId } from './types';

/**
 * Manages map ownership (unlocked IDs) and active selected map.
 * Crystal Cave is always permanently unlocked.
 */
export class MapManager {
  private unlocked = new Set<MapId>(['crystal']);
  private selectedMap: MapId = 'crystal';

  constructor(unlockedMaps: MapId[], selectedMap: MapId) {
    this.unlocked = new Set<MapId>(['crystal']);
    for (const id of unlockedMaps) {
      if (isValidMapId(id)) {
        this.unlocked.add(id);
      }
    }
    this.selectedMap = isValidMapId(selectedMap) && this.unlocked.has(selectedMap) ? selectedMap : 'crystal';
  }

  public isUnlocked(id: MapId): boolean {
    if (MAP_CONFIGS[id].unlockPrice <= 0) return true;
    return this.unlocked.has(id);
  }

  public getUnlockedList(): MapId[] {
    return Array.from(this.unlocked);
  }

  public getSelectedMap(): MapId {
    return this.selectedMap;
  }

  public getUnlockPrice(id: MapId): number {
    return Math.max(0, getMapConfig(id).unlockPrice);
  }

  public unlock(id: MapId): boolean {
    if (this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    return true;
  }

  public select(id: MapId): boolean {
    if (!this.isUnlocked(id)) return false;
    this.selectedMap = id;
    return true;
  }
}
