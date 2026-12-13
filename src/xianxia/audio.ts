// Procedural Xianxia Combat & Hit-Feel Web Audio Engine
// Throttled layered impacts so mowing 200+ enemies sounds crispy and rhythmic without clipping!

import { platform } from '../platform/minigame';
import type { ElementType } from './core/types';

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

class XianxiaAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastSliceTs = 0;
  private lastElemHitTs = 0;
  private lastXpTs = 0;
  private xpPitchIdx = 0;
  private lastThunderTs = 0;
  private lastCausalTs = 0;
  private lastIgniteTs = 0;

  constructor() {
    platform.onLifecycle({
      onShow: () => {
        if (!this.muted && this.ctx?.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      },
    });
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      this.ctx = platform.createAudioContext();
      if (!this.ctx) return null;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Crisp sword-slice hit feel (throttled for 200-minion mowing) */
  public playSliceHit(isCrit = false): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!isCrit && now - this.lastSliceTs < 0.038) return;
    this.lastSliceTs = now;

    // Sharp metallic transient
    this.noiseBurst(ctx, now, isCrit ? 3400 : 2500 + Math.random() * 700, isCrit ? 0.14 : 0.08, 0.035);

    // Punchy low-mid body thump so hits feel weighty!
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isCrit ? 'triangle' : 'sine';
    const f = isCrit ? 290 : 170 + Math.random() * 55;
    osc.frequency.setValueAtTime(f * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.065);
    g.gain.setValueAtTime(isCrit ? 0.19 : 0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Glacial crystal freeze / shatter chime */
  public playIceShatter(big = false): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = big ? [1567.98, 2093.0, 2637.02] : [1318.51, 1760.0];
    freqs.forEach((freq, i) => {
      const t = now + i * 0.025;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.14);
      g.gain.setValueAtTime(big ? 0.14 : 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
    this.noiseBurst(ctx, now, 4600, big ? 0.14 : 0.07, 0.06);
  }

  /** Chain lightning crisp crackle */
  public playThunder(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastThunderTs < 0.09) return;
    this.lastThunderTs = now;

    this.noiseBurst(ctx, now, 1800, 0.16, 0.11);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.14);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Sword dash air whoosh */
  public playDash(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 950, 0.12, 0.14);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.1);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Ascending pentatonic chime when sucking up XP spirit gems */
  public playXpPickup(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastXpTs < 0.045) return;
    if (now - this.lastXpTs > 0.4) this.xpPitchIdx = 0;
    this.lastXpTs = now;

    const freq = PENTATONIC[this.xpPitchIdx % PENTATONIC.length];
    this.xpPitchIdx = Math.min(PENTATONIC.length - 1, this.xpPitchIdx + 1);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Boss elemental shield shatter + dramatic bass drop */
  public playShieldBreak(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sub impact drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.42);
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.48);

    this.playIceShatter(true);
    this.noiseBurst(ctx, now, 2200, 0.24, 0.24);
  }

  /** Realm breakthrough / AI Spell Forge triumphant chime */
  public playBreakthrough(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
    this.noiseBurst(ctx, now, 1200, 0.15, 0.18);
  }

  /** Heavy earth slam / meteor impact */
  public playHeavySlam(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    this.noiseBurst(ctx, now, 700, 0.18, 0.16);
  }

  /** Ascending pentatonic guzheng/celestial resonance chime for Causal Combos & Enlightenment Surge */
  public playCausalResonance(combo: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isSurge = combo > 0 && combo % 5 === 0;
    if (!isSurge && now - this.lastCausalTs < 0.085) return;
    this.lastCausalTs = now;

    const baseIdx = Math.min(PENTATONIC.length - 1, Math.max(0, (combo - 1) % PENTATONIC.length));
    const notes = isSurge
      ? [PENTATONIC[0], PENTATONIC[2], PENTATONIC[4], PENTATONIC[5], PENTATONIC[7]]
      : [PENTATONIC[baseIdx], PENTATONIC[Math.min(PENTATONIC.length - 1, baseIdx + 2)]];

    notes.forEach((freq, i) => {
      const t = now + i * (isSurge ? 0.045 : 0.025);
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      overtone.frequency.setValueAtTime(freq * 2, t);
      const peak = isSurge ? 0.13 : 0.09;
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isSurge ? 0.42 : 0.22));
      osc.connect(g);
      overtone.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + (isSurge ? 0.44 : 0.24));
      overtone.stop(t + (isSurge ? 0.44 : 0.24));
    });

    if (isSurge) {
      this.noiseBurst(ctx, now, 2600, 0.12, 0.16);
    }
  }

  /** Fiery sword ignition / flame-infusion whoosh */
  public playFireIgnite(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastIgniteTs < 0.08) return;
    this.lastIgniteTs = now;

    this.noiseBurst(ctx, now, 1150, 0.14, 0.16);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.12);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Distinct 7-element combat hit texture (45ms throttle for crisp, non-muddy horde feedback) */
  public playElementalHit(element: ElementType): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastElemHitTs < 0.045) return;
    this.lastElemHitTs = now;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const jitter = 0.94 + Math.random() * 0.12;

    if (element === 'metal') {
      // Crisp ringing sword chime
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(760 * jitter, now + 0.075);
      g.gain.setValueAtTime(0.085, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      this.noiseBurst(ctx, now, 3600, 0.075, 0.032);
    } else if (element === 'water') {
      // Crystalline ice bell
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1680 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(2180 * jitter, now + 0.09);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      this.noiseBurst(ctx, now, 4800, 0.055, 0.04);
    } else if (element === 'fire') {
      // Crackling fiery ember burst
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.08);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      this.noiseBurst(ctx, now, 1380, 0.11, 0.065);
    } else if (element === 'thunder') {
      // High-frequency electric arc zap
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.065);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      this.noiseBurst(ctx, now, 2850, 0.095, 0.05);
    } else if (element === 'earth') {
      // Heavy stone impact rumble
      osc.type = 'sine';
      osc.frequency.setValueAtTime(138 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      this.noiseBurst(ctx, now, 620, 0.1, 0.07);
    } else if (element === 'wood') {
      // Venomous poison hiss
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(430 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      this.noiseBurst(ctx, now, 2300, 0.095, 0.075);
    } else {
      // Void gravity distortion pulse
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      this.noiseBurst(ctx, now, 520, 0.07, 0.07);
    }

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Boss 50% HP Phase 2 Enrage: deep demonic roar + metallic shield-reignition chord */
  public playBossPhase2Roar(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Deep sub-bass demonic roar sweep
    const roar = ctx.createOscillator();
    const roarFilter = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(132, now);
    roar.frequency.exponentialRampToValueAtTime(46, now + 0.58);
    roarFilter.type = 'lowpass';
    roarFilter.frequency.setValueAtTime(520, now);
    roarFilter.frequency.exponentialRampToValueAtTime(150, now + 0.58);
    roarGain.gain.setValueAtTime(0.26, now);
    roarGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    roar.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(ctx.destination);
    roar.start(now);
    roar.stop(now + 0.64);

    // 2. Fiery wind burst
    this.noiseBurst(ctx, now, 860, 0.22, 0.36);

    // 3. Metallic shield-reignition harmonic chord
    const chord = [440, 659.25, 880, 1318.51];
    chord.forEach((f, idx) => {
      const t = now + 0.08 + idx * 0.035;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.34);
      g.gain.setValueAtTime(0.095, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  /** ☯ Taiji Sword-Heart Ultimate release: epic pentatonic ascending fanfare + resonant sword-choir burst! */
  public playUltimateRelease(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Deep celestial gong sub-drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(195, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.55);
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.62);

    // 2. Ascending heroic pentatonic sword-choir chord
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      harm.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      harm.frequency.setValueAtTime(f * 2, t);
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      osc.connect(g);
      harm.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      harm.start(t);
      osc.stop(t + 0.58);
      harm.stop(t + 0.58);
    });

    this.noiseBurst(ctx, now, 3200, 0.22, 0.28);
    this.noiseBurst(ctx, now + 0.14, 1800, 0.16, 0.24);
  }

  /** 🎁 Immortal Treasure Chest / Qi Node Capture crystal jade chime */
  public playChestPickup(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.02, t + 0.34);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
    this.noiseBurst(ctx, now + 0.05, 4200, 0.08, 0.12);
  }

  private noiseBurst(
    ctx: AudioContext,
    start: number,
    freq: number,
    vol: number,
    dur: number
  ): void {
    const size = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp((-i / size) * 5.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(1.8, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
  }
}

export const sfx = new XianxiaAudioEngine();
