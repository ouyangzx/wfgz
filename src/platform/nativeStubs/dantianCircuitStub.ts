/** Native zero-DOM stub for Web-only Dantian Circuit HUD panel (native keeps core elemental reactions lean). */
export type DantianCircuitId = 'sword_fire_cycle' | 'ice_thunder_cycle' | 'five_element_cycle' | 'void_bastion_cycle';

export function getDantianCircuitSpec(id: DantianCircuitId) {
  return {
    id,
    name: '五行相生周天',
    shortName: '相生周天',
    icon: '☯️',
    accentCss: '#38e8d8',
    chainLabel: '五行循环',
    decayGamma: 0.68,
  };
}

export class DantianCircuitRuntime {
  private activeId: DantianCircuitId = 'five_element_cycle';
  public reset(): void {}
  public select(id: DantianCircuitId): void { this.activeId = id; }
  public tick(_dt: number): void {}
  public getDecayGamma(): number { return 0.68; }
  public getDamageMult(_el?: string, _isReaction?: boolean): number { return 1.0; }
  public onCausalTrigger(_kind?: string): { surgeTriggered: boolean; chargePct: number; cdRefundPct: number; bonusVulnSec: number } {
    return { surgeTriggered: false, chargePct: 0, cdRefundPct: 0, bonusVulnSec: 0 };
  }
  public getSnapshot() {
    return {
      activeId: this.activeId,
      spec: getDantianCircuitSpec(this.activeId),
      charge: 0,
      cyclesCompleted: 0,
      surgeReadyFlash: 0,
    };
  }
}
