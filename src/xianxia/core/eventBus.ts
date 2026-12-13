import { CausalSynergyId, ElementType, TowerKind } from './types';

export interface GameEventMap {
  'enemy:killed': { x: number; z: number; element: ElementType; totalKills: number };
  'reaction:triggered': { reactionId: string; name: string; x: number; z: number; damage: number };
  'causal:triggered': {
    synergyId: CausalSynergyId;
    label: string;
    combo: number;
    x: number;
    z: number;
  };
  'boss:spawned': { name: string; element: ElementType; weakness: ElementType };
  'boss:shield_broken': { name: string; byElement: ElementType };
  'boss:killed': { name: string; wave: number };
  'spell:cast': { spellId: string; spellName: string; element: ElementType };
  'tower:deployed': { kind: TowerKind; x: number; z: number };
  'realm:breakthrough': { level: number; realmName: string };
}

type Handler<T> = (payload: T) => void;

/**
 * Lightweight typed EventBus for zero-coupling extensions
 * (achievements, cloud analytics, daily quests, combo trackers, audio hooks).
 */
export class GameEventBus {
  private listeners = new Map<keyof GameEventMap, Set<Handler<any>>>();

  public on<K extends keyof GameEventMap>(event: K, handler: Handler<GameEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => set?.delete(handler);
  }

  public emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // Keep game loop resilient if a subscriber throws
      }
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
