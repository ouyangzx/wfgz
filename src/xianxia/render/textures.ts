import * as THREE from 'three';
import { platform } from '../../platform/minigame';

const canvasCache = new Map<string, HTMLCanvasElement>();
const spriteTextureCache = new Map<string, THREE.Texture>();
let sharedTextureLoader: THREE.TextureLoader | null = null;

/**
 * Loads and caches an HD-2D sprite or atlas PNG texture with sRGB color space
 * and crisp trilinear mipmapped filtering (LinearMipmapLinearFilter).
 */
export function loadSpriteTexture(url: string): THREE.Texture {
  const existing = spriteTextureCache.get(url);
  if (existing) return existing;

  if (!sharedTextureLoader) {
    sharedTextureLoader = new THREE.TextureLoader();
  }
  const resolvedUrl = platform.kind !== 'web' ? url.replace(/^\.\//, '') : url;
  const tex = sharedTextureLoader.load(resolvedUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  spriteTextureCache.set(url, tex);
  return tex;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = platform.createOffscreenCanvas(size, size) as unknown as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Offscreen 2D canvas unavailable');
  }
  return [canvas, canvas.getContext('2d')];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options?: { repeat?: boolean; srgb?: boolean }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (options?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (options?.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG (Mulberry32) so stone textures stay reproducible & flicker-free */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Rich seamless carved dark emerald-slate Xianxia temple stone tile pattern
 * with beveled mortar lines, subtle chiseled cloud-fret relief, faint jade moss,
 * and delicate mineral stone grain (RepeatWrapping enabled).
 */
export function createStoneTileTexture(): THREE.CanvasTexture {
  const cacheKey = 'stone_tile_v1';
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 512;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const rand = mulberry32(0x5849414e);

      // Recessed mortar base (clean slate-jade seam)
      ctx.fillStyle = '#334a54';
      ctx.fillRect(0, 0, size, size);

      const grid = 4;
      const cell = size / grid; // 128px per temple flagstone
      const gap = 5;

      for (let gy = 0; gy < grid; gy++) {
        for (let gx = 0; gx < grid; gx++) {
          const x = gx * cell + gap * 0.5;
          const y = gy * cell + gap * 0.5;
          const w = cell - gap;
          const h = cell - gap;

          // Sunlit Guochao carved bluestone variation matching mat_floor_albedo
          const v = (rand() - 0.5) * 16;
          const r = Math.round(98 + v * 0.7);
          const g = Math.round(124 + v * 0.85);
          const b = Math.round(126 + v * 0.85);

          const slabGrad = ctx.createLinearGradient(x, y, x + w, y + h);
          slabGrad.addColorStop(0, `rgb(${r + 12}, ${g + 13}, ${b + 12})`);
          slabGrad.addColorStop(0.55, `rgb(${r}, ${g}, ${b})`);
          slabGrad.addColorStop(1, `rgb(${r - 10}, ${g - 11}, ${b - 11})`);
          ctx.fillStyle = slabGrad;
          ctx.fillRect(x, y, w, h);

          // Crisp chiseled stone bevel: bright top-left, shaded bottom-right
          ctx.strokeStyle = 'rgba(210, 242, 238, 0.34)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 1, y + h - 1);
          ctx.lineTo(x + 1, y + 1);
          ctx.lineTo(x + w - 1, y + 1);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(7, 17, 24, 0.48)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x + w - 1, y + 1);
          ctx.lineTo(x + w - 1, y + h - 1);
          ctx.lineTo(x + 1, y + h - 1);
          ctx.stroke();

          // Subtle carved Xianxia temple inset border + corner notches (回纹 relief)
          const inset = 12;
          const notch = 8;
          ctx.strokeStyle = 'rgba(13, 28, 36, 0.36)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + inset + notch, y + inset);
          ctx.lineTo(x + w - inset - notch, y + inset);
          ctx.lineTo(x + w - inset - notch, y + inset + notch);
          ctx.lineTo(x + w - inset, y + inset + notch);
          ctx.lineTo(x + w - inset, y + h - inset - notch);
          ctx.lineTo(x + w - inset - notch, y + h - inset - notch);
          ctx.lineTo(x + w - inset - notch, y + h - inset);
          ctx.lineTo(x + inset + notch, y + h - inset);
          ctx.lineTo(x + inset + notch, y + h - inset - notch);
          ctx.lineTo(x + inset, y + h - inset - notch);
          ctx.lineTo(x + inset, y + inset + notch);
          ctx.lineTo(x + inset + notch, y + inset + notch);
          ctx.closePath();
          ctx.stroke();

          // Faint luminous mineral edge catch on carved inner line
          ctx.strokeStyle = 'rgba(126, 212, 214, 0.08)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + inset + 2, y + inset + 2, w - inset * 2 - 4, h - inset * 2 - 4);

          // Occasional subtle hairline stone fracture
          if (rand() > 0.58) {
            ctx.strokeStyle = 'rgba(10, 22, 29, 0.38)';
            ctx.lineWidth = 1.1;
            const sx = x + 18 + rand() * (w - 36);
            const sy = y + 18 + rand() * (h - 36);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            let cx = sx;
            let cy = sy;
            for (let s = 0; s < 3; s++) {
              cx += (rand() - 0.5) * 24;
              cy += (rand() - 0.5) * 24;
              ctx.lineTo(cx, cy);
            }
            ctx.stroke();
          }
        }
      }

      // Faint emerald-jade moss wisps tucked into mortar intersections (wrapped seamlessly)
      for (let i = 0; i < 26; i++) {
        const onVertical = rand() > 0.5;
        const gridIdx = Math.floor(rand() * grid);
        const mx = onVertical ? gridIdx * cell + (rand() - 0.5) * 8 : rand() * size;
        const my = onVertical ? rand() * size : gridIdx * cell + (rand() - 0.5) * 8;
        const rad = 7 + rand() * 14;
        const alpha = 0.14 + rand() * 0.16;

        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const px = mx + ox;
            const py = my + oy;
            if (px + rad < 0 || px - rad > size || py + rad < 0 || py - rad > size) continue;
            const mossGrad = ctx.createRadialGradient(px, py, 0, px, py, rad);
            mossGrad.addColorStop(0, `rgba(45, 166, 126, ${alpha})`);
            mossGrad.addColorStop(0.55, `rgba(26, 114, 92, ${alpha * 0.55})`);
            mossGrad.addColorStop(1, 'rgba(20, 90, 72, 0)');
            ctx.fillStyle = mossGrad;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Delicate tiled mineral stone grain speckles across slabs
      for (let i = 0; i < 2400; i++) {
        const px = Math.floor(rand() * size);
        const py = Math.floor(rand() * size);
        const light = rand() > 0.52;
        ctx.fillStyle = light
          ? `rgba(176, 232, 232, ${0.03 + rand() * 0.06})`
          : `rgba(8, 19, 25, ${0.05 + rand() * 0.08})`;
        const dot = rand() > 0.85 ? 2 : 1;
        ctx.fillRect(px, py, dot, dot);
      }

      // Faint weathered mortar groove line accent for extra crispness at 45° camera angle
      ctx.strokeStyle = 'rgba(6, 14, 20, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= grid; i++) {
        const p = i * cell;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      }
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: true, srgb: true });
}

/** Parse hex (#rgb / #rrggbb) to r,g,b with graceful fallback */
function hexToRgb(css: string): [number, number, number] {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(css.trim());
  if (!m) return [255, 213, 102];
  const hex = m[1];
  if (hex.length === 3) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
    ];
  }
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

/**
 * Razor-sharp glowing Taiji Yin-Yang + 8 Trigrams (八卦) outer rune ring
 * with transparent background for Sanctuary Gate, Bagua Sword Domain, and Hero Aura.
 */
export function createBaguaTexture(primaryCss = '#ffd566'): THREE.CanvasTexture {
  const cacheKey = `bagua_${primaryCss}`;
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 512;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const cx = size * 0.5;
      const cy = size * 0.5;
      const [pr, pg, pb] = hexToRgb(primaryCss);

      // Soft ambient celestial aura tinted to primaryCss, fading cleanly to 0 before edge
      const aura = ctx.createRadialGradient(cx, cy, 24, cx, cy, 246);
      aura.addColorStop(0, `rgba(${Math.min(255, pr + 45)}, ${Math.min(255, pg + 45)}, ${Math.min(255, pb + 45)}, 0.24)`);
      aura.addColorStop(0.55, `rgba(${pr}, ${pg}, ${pb}, 0.16)`);
      aura.addColorStop(0.82, `rgba(${pr}, ${pg}, ${pb}, 0.06)`);
      aura.addColorStop(1, `rgba(${pr}, ${pg}, ${pb}, 0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 246, 0, Math.PI * 2);
      ctx.fill();

      // Helper for drawing crisp octagonal frames
      const drawOctagon = (radius: number, lineWidth: number, stroke: string, glowBlur: number) => {
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.shadowColor = primaryCss;
        ctx.shadowBlur = glowBlur;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          const x = cx + Math.cos(a) * radius;
          const y = cy + Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      };

      // Outer ornate octagon & concentric rings
      drawOctagon(232, 5.5, primaryCss, 14);
      drawOctagon(232, 2.0, '#fffbeb', 4);
      drawOctagon(218, 2.4, primaryCss, 8);

      // 8 vertex lotus/diamond finials at octagon corners
      ctx.save();
      ctx.shadowColor = primaryCss;
      ctx.shadowBlur = 10;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
        ctx.rotate(a);
        ctx.fillStyle = primaryCss;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-10, 0);
        ctx.lineTo(0, -6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Radial divider spokes between the 8 trigram sectors
      ctx.save();
      ctx.strokeStyle = primaryCss;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 114, cy + Math.sin(a) * 114);
        ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
        ctx.stroke();
      }
      ctx.restore();

      // Concentric circles framing the Trigrams & center Taiji
      const drawRing = (r: number, width: number, color: string, blur: number, alpha = 1) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.shadowColor = primaryCss;
        ctx.shadowBlur = blur;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      drawRing(206, 2.5, primaryCss, 8, 0.8);
      drawRing(116, 4.5, primaryCss, 12, 0.98);
      drawRing(116, 1.8, '#ffffff', 4, 0.9);
      drawRing(104, 2.0, primaryCss, 6, 0.72);

      // Authentic Early Heaven Bagua (先天八卦): [inner, mid, outer] where 1 = Yang solid, 0 = Yin broken
      const trigrams: [number, number, number][] = [
        [1, 1, 1], // 乾 Qian (Top)
        [1, 1, 0], // 巽 Xun
        [0, 1, 0], // 坎 Kan
        [1, 0, 0], // 艮 Gen
        [0, 0, 0], // 坤 Kun (Bottom)
        [0, 0, 1], // 震 Zhen
        [1, 0, 1], // 离 Li
        [0, 1, 1], // 兑 Dui
      ];

      const barRadii = [138, 160, 182];
      const barWidth = 62;
      const barHeight = 11;
      const yinGap = 13;

      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4 - Math.PI / 2;
        const lines = trigrams[i];

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        for (let row = 0; row < 3; row++) {
          const r = barRadii[row];
          const isYang = lines[row] === 1;

          // Glow pass + razor-crisp incandescent core pass
          const drawBar = (fill: string, blur: number, pad: number) => {
            ctx.save();
            ctx.fillStyle = fill;
            ctx.shadowColor = primaryCss;
            ctx.shadowBlur = blur;
            const bw = barWidth - pad * 2;
            const bh = barHeight - pad * 2;
            const rx = r - bh * 0.5;
            if (isYang) {
              ctx.fillRect(rx, -bw * 0.5, bh, bw);
            } else {
              const seg = (bw - yinGap) * 0.5;
              ctx.fillRect(rx, -bw * 0.5, bh, seg);
              ctx.fillRect(rx, yinGap * 0.5, bh, seg);
            }
            ctx.restore();
          };

          drawBar(primaryCss, 12, 0);
          drawBar('#fffef2', 3, 2.6);
        }
        ctx.restore();
      }

      // Razor-sharp Center Taiji Yin-Yang (太极阴阳鱼)
      const taijiR = 88;
      ctx.save();
      ctx.translate(cx, cy);

      // Subtle dark-jade Yin backdrop so Taiji contrast pops cleanly over any scene
      ctx.fillStyle = 'rgba(10, 26, 32, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, 0, Math.PI * 2);
      ctx.fill();

      // Yang (luminous golden-white) half S-curve
      ctx.save();
      ctx.shadowColor = primaryCss;
      ctx.shadowBlur = 16;
      const yangGrad = ctx.createLinearGradient(0, -taijiR, 0, taijiR);
      yangGrad.addColorStop(0, '#fffef4');
      yangGrad.addColorStop(0.55, primaryCss);
      yangGrad.addColorStop(1, '#fff6cc');
      ctx.fillStyle = yangGrad;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, -Math.PI / 2, Math.PI / 2, false);
      ctx.arc(0, taijiR * 0.5, taijiR * 0.5, Math.PI / 2, -Math.PI / 2, false);
      ctx.arc(0, -taijiR * 0.5, taijiR * 0.5, Math.PI / 2, -Math.PI / 2, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Luminous S-curve divider rim & outer Taiji circle
      ctx.save();
      ctx.strokeStyle = '#fffef2';
      ctx.lineWidth = 3.2;
      ctx.shadowColor = primaryCss;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, 0, Math.PI * 2);
      ctx.stroke();

      // Yin eye inside Yang lobe (dark jade dot with bright ring)
      ctx.fillStyle = '#0d222b';
      ctx.beginPath();
      ctx.arc(0, -taijiR * 0.5, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = primaryCss;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Yang eye inside Yin lobe (incandescent bright core)
      ctx.fillStyle = '#fffef4';
      ctx.shadowColor = primaryCss;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, taijiR * 0.5, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: false, srgb: true });
}

/**
 * Smooth soft radial additive glow sprite with bright white core
 * tapering smoothly to a transparent edge (for THREE.Points vertex-colored bursts).
 */
export function createGlowParticleTexture(): THREE.CanvasTexture {
  const cacheKey = 'glow_particle_v1';
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 128;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half - 2);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.14, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.62)');
      grad.addColorStop(0.56, 'rgba(255, 255, 255, 0.22)');
      grad.addColorStop(0.80, 'rgba(255, 255, 255, 0.05)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Subtle hot pinpoint center for punchy additive sparks
      const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.28);
      core.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
      core.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(half, half, half * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: false, srgb: true });
}

/**
 * Sharp curved painterly crescent sword-slash trail with luminous white core
 * and fading directional wake (tintable via Three.js material.color).
 */
export function createSlashCrescentTexture(): THREE.CanvasTexture {
  const cacheKey = 'slash_crescent_v1';
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const cx = size * 0.5;
      const cy = size * 0.5;
      const startAng = -Math.PI * 0.78;
      const endAng = Math.PI * 0.48;
      const steps = 64;

      // Helper to build tapered crescent polygon along arc
      const buildCrescentPath = (outerR: number, maxThickness: number, bias: number) => {
        const outerPts: [number, number][] = [];
        const innerPts: [number, number][] = [];

        for (let i = 0; i <= steps; i++) {
          const t = i / steps; // 0 = fading tail, 1 = razor leading tip
          const ang = startAng + (endAng - startAng) * t;

          // Asymmetric dynamic blade thickness: swells near leading third, tapers to needle tips
          const profile = Math.pow(Math.sin(t * Math.PI), 0.72) * (0.35 + 0.65 * Math.pow(t, bias));
          const rOut = outerR + Math.sin(t * Math.PI) * 6;
          const rIn = rOut - maxThickness * profile;

          outerPts.push([cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut]);
          innerPts.push([cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn]);
        }

        ctx.beginPath();
        ctx.moveTo(outerPts[0][0], outerPts[0][1]);
        for (let i = 1; i < outerPts.length; i++) {
          ctx.lineTo(outerPts[i][0], outerPts[i][1]);
        }
        for (let i = innerPts.length - 1; i >= 0; i--) {
          ctx.lineTo(innerPts[i][0], innerPts[i][1]);
        }
        ctx.closePath();
      };

      // Directional fade gradient from tail to blazing leading tip
      const tailX = cx + Math.cos(startAng) * 96;
      const tailY = cy + Math.sin(startAng) * 96;
      const tipX = cx + Math.cos(endAng) * 98;
      const tipY = cy + Math.sin(endAng) * 98;

      // 1. Soft outer ethereal qi bloom wake
      ctx.save();
      const wakeGrad = ctx.createLinearGradient(tailX, tailY, tipX, tipY);
      wakeGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      wakeGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.28)');
      wakeGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.62)');
      wakeGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.85)');
      ctx.fillStyle = wakeGrad;
      ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
      ctx.shadowBlur = 18;
      buildCrescentPath(100, 56, 0.45);
      ctx.fill();
      ctx.restore();

      // 2. Painterly brushed energy ribbons trailing behind the cutting edge
      for (let ribbon = 0; ribbon < 3; ribbon++) {
        ctx.save();
        const rRadius = 92 - ribbon * 12;
        const ribGrad = ctx.createLinearGradient(tailX, tailY, tipX, tipY);
        ribGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
        ribGrad.addColorStop(0.45, `rgba(255, 255, 255, ${0.34 - ribbon * 0.08})`);
        ribGrad.addColorStop(0.92, `rgba(255, 255, 255, ${0.65 - ribbon * 0.14})`);
        ribGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
        ctx.strokeStyle = ribGrad;
        ctx.lineWidth = 4.5 - ribbon * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, rRadius, startAng + ribbon * 0.14, endAng - 0.04);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Razor-bright incandescent sword-edge core
      ctx.save();
      const coreGrad = ctx.createLinearGradient(tailX, tailY, tipX, tipY);
      coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      coreGrad.addColorStop(0.24, 'rgba(255, 255, 255, 0.42)');
      coreGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.96)');
      coreGrad.addColorStop(1.0, 'rgba(255, 255, 255, 1.0)');
      ctx.fillStyle = coreGrad;
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      buildCrescentPath(103, 22, 0.7);
      ctx.fill();
      ctx.restore();

      // 4. Delicate trailing qi spark flecks along wake
      const rand = mulberry32(0x534c4153);
      for (let i = 0; i < 18; i++) {
        const t = 0.08 + rand() * 0.78;
        const ang = startAng + (endAng - startAng) * t;
        const rad = 64 + rand() * 40;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        const sr = 1.2 + rand() * 2.4;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.25 + t * 0.65) * rand()})`;
        ctx.beginPath();
        ctx.arc(px, py, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: false, srgb: true });
}

/**
 * Ornate concentric Xianxia magic rune circle (transparent background)
 * for Tower Range Rings, Hero Aura, Frost Roads, Black Hole Accretion, and Boss Telegraphs.
 */
export function createRuneCircleTexture(colorCss = '#5ce1e6'): THREE.CanvasTexture {
  const cacheKey = `rune_circle_${colorCss}`;
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 512;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const cx = size * 0.5;
      const cy = size * 0.5;
      const [cr, cg, cb] = hexToRgb(colorCss);

      // Soft inner halo ring wash tinted to colorCss (transparent center & outer edge)
      const halo = ctx.createRadialGradient(cx, cy, 110, cx, cy, 246);
      halo.addColorStop(0.0, `rgba(${cr}, ${cg}, ${cb}, 0.0)`);
      halo.addColorStop(0.55, `rgba(${cr}, ${cg}, ${cb}, 0.06)`);
      halo.addColorStop(0.84, `rgba(${cr}, ${cg}, ${cb}, 0.18)`);
      halo.addColorStop(0.95, `rgba(${cr}, ${cg}, ${cb}, 0.08)`);
      halo.addColorStop(1.0, `rgba(${cr}, ${cg}, ${cb}, 0.0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 246, 0, Math.PI * 2);
      ctx.fill();

      const strokeCircle = (r: number, width: number, stroke: string, blur: number, alpha = 1, dash?: number[]) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.shadowColor = colorCss;
        ctx.shadowBlur = blur;
        if (dash) ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      // Outer twin boundary rings with luminous core
      strokeCircle(232, 5.0, colorCss, 14, 0.96);
      strokeCircle(232, 1.8, '#ffffff', 4, 0.85);
      strokeCircle(216, 2.2, colorCss, 8, 0.78);

      // Fine dotted celestial orbit between rings
      strokeCircle(224, 2.0, '#ffffff', 4, 0.55, [4, 10]);

      // Inner talisman frame rings
      strokeCircle(168, 3.0, colorCss, 10, 0.88);
      strokeCircle(168, 1.2, '#ffffff', 3, 0.7);
      strokeCircle(148, 1.8, colorCss, 6, 0.52, [10, 8]);
      strokeCircle(84, 2.4, colorCss, 8, 0.65);

      // 8-point sacred interlocking Xianxia formation star (two rotated squares)
      ctx.save();
      ctx.strokeStyle = colorCss;
      ctx.shadowColor = colorCss;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.52;
      for (const offset of [0, Math.PI / 4]) {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = offset + (i * Math.PI) / 2;
          const x = cx + Math.cos(a) * 166;
          const y = cy + Math.sin(a) * 166;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      // 8 cardinal & ordinal ornate diamond-cloud nodes on outer rim
      ctx.save();
      ctx.shadowColor = colorCss;
      ctx.shadowBlur = 10;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
        ctx.rotate(a);

        // Diamond jewel node
        ctx.fillStyle = colorCss;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-11, 0);
        ctx.lineTo(0, -7);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Radial accent spoke from inner ring to outer frame
        ctx.save();
        ctx.strokeStyle = colorCss;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
        ctx.lineTo(cx + Math.cos(a) * 146, cy + Math.sin(a) * 146);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 16 stylized geometric Daoist talisman runes (道家抽象几何符纹) in the band r=174..210
      const runeCount = 16;
      const runeRadius = 192;
      for (let i = 0; i < runeCount; i++) {
        const a = (i * Math.PI * 2) / runeCount + Math.PI / runeCount;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * runeRadius, cy + Math.sin(a) * runeRadius);
        ctx.rotate(a + Math.PI / 2);

        const variant = i % 4;
        const drawGlyph = (stroke: string, lw: number, blur: number) => {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = colorCss;
          ctx.shadowBlur = blur;
          ctx.beginPath();

          if (variant === 0) {
            // Celestial Spear Seal (天剑符)
            ctx.moveTo(0, -13);
            ctx.lineTo(0, 13);
            ctx.moveTo(-8, -5);
            ctx.lineTo(0, -13);
            ctx.lineTo(8, -5);
            ctx.moveTo(-7, 4);
            ctx.lineTo(7, 4);
          } else if (variant === 1) {
            // Cloud-Lightning Coil Seal (雷云符)
            ctx.moveTo(-8, -11);
            ctx.lineTo(8, -11);
            ctx.lineTo(-6, 0);
            ctx.lineTo(7, 0);
            ctx.lineTo(-4, 12);
            ctx.moveTo(0, -14);
            ctx.lineTo(0, 12);
          } else if (variant === 2) {
            // Diamond-Moon Array Seal (玄月符)
            ctx.moveTo(0, -12);
            ctx.lineTo(8, 0);
            ctx.lineTo(0, 12);
            ctx.lineTo(-8, 0);
            ctx.closePath();
            ctx.moveTo(-10, 0);
            ctx.lineTo(10, 0);
          } else {
            // Triple-Peak Mountain Seal (镇岳符)
            ctx.moveTo(-9, 10);
            ctx.lineTo(-9, -4);
            ctx.moveTo(0, 10);
            ctx.lineTo(0, -12);
            ctx.moveTo(9, 10);
            ctx.lineTo(9, -4);
            ctx.moveTo(-9, 10);
            ctx.lineTo(9, 10);
            ctx.moveTo(-6, -1);
            ctx.lineTo(6, -1);
          }
          ctx.stroke();
        };

        drawGlyph(colorCss, 3.6, 8);
        drawGlyph('#ffffff', 1.3, 2);
        ctx.restore();
      }
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: false, srgb: true });
}

/**
 * 512x512 4x4 (16-frame, row-major top-left frame 0 -> bottom-right frame 15)
 * hand-crafted painterly radial Guochao ink-flame & qi shockwave explosion flipbook
 * with transparent background and tintable luminous white/gold values.
 */
export function createExplosionFlipbookTexture(): THREE.CanvasTexture {
  const cacheKey = 'explosion_flipbook_4x4_v1';
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 512;
    const cols = 4;
    const rows = 4;
    const cell = size / cols; // 128px per frame
    const [c, ctx] = makeCanvas(size);
    canvas = c;

    if (ctx) {
      const rand = mulberry32(0x4558504c);

      // Pre-generate deterministic radial lobe & ember tracks so motion flows smoothly across all 16 frames
      const lobeCount = 9;
      const lobes = Array.from({ length: lobeCount }, (_, i) => ({
        angle: (i / lobeCount) * Math.PI * 2 + (rand() - 0.5) * 0.28,
        speed: 0.84 + rand() * 0.32,
        sizeScale: 0.78 + rand() * 0.44,
        curl: (rand() > 0.5 ? 1 : -1) * (0.28 + rand() * 0.35),
      }));

      const rayCount = 14;
      const rays = Array.from({ length: rayCount }, (_, i) => ({
        angle: (i / rayCount) * Math.PI * 2 + (rand() - 0.5) * 0.22,
        lenScale: 0.72 + rand() * 0.45,
        width: 1.5 + rand() * 2.2,
      }));

      const emberCount = 16;
      const embers = Array.from({ length: emberCount }, () => ({
        angle: rand() * Math.PI * 2,
        speed: 0.65 + rand() * 0.55,
        radius: 1.4 + rand() * 2.6,
        phase: rand() * 0.25,
      }));

      for (let frame = 0; frame < cols * rows; frame++) {
        const col = frame % cols;
        const row = Math.floor(frame / cols);
        const x0 = col * cell;
        const y0 = row * cell;
        const cx = x0 + cell * 0.5;
        const cy = y0 + cell * 0.5;
        const t = frame / (cols * rows - 1); // 0.0 -> 1.0

        // Ease-out expansion curve
        const expand = 1 - Math.pow(1 - t, 2.35);
        // Smooth fade-out envelope in late frames
        const fade = t < 0.58 ? 1.0 : Math.max(0, 1 - (t - 0.58) / 0.42);

        ctx.save();
        // Strict per-cell clip with 3px safe gutter so mipmaps never bleed across frames
        ctx.beginPath();
        ctx.rect(x0 + 3, y0 + 3, cell - 6, cell - 6);
        ctx.clip();

        // 1. Hot incandescent central flash (strongest in frames 0..5, hollows out smoothly)
        if (t < 0.62) {
          const coreAlpha = Math.pow(1 - t / 0.62, 1.35);
          const coreR = 14 + expand * 36;
          const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
          coreGrad.addColorStop(0.0, `rgba(255, 255, 255, ${Math.min(1, coreAlpha * 1.15)})`);
          coreGrad.addColorStop(0.35, `rgba(255, 252, 238, ${coreAlpha * 0.85})`);
          coreGrad.addColorStop(0.72, `rgba(255, 240, 200, ${coreAlpha * 0.34})`);
          coreGrad.addColorStop(1.0, 'rgba(255, 235, 185, 0)');
          ctx.fillStyle = coreGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2. Crisp starflare & radial qi needles during initial impact (frames 0..4)
        if (t < 0.35) {
          const flareAlpha = 1 - t / 0.35;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.strokeStyle = `rgba(255, 255, 255, ${flareAlpha * 0.95})`;
          ctx.lineCap = 'round';
          for (const ray of rays) {
            const innerR = 4 + t * 28;
            const outerR = (18 + expand * 44) * ray.lenScale;
            ctx.lineWidth = ray.width * (0.4 + 0.6 * flareAlpha);
            ctx.beginPath();
            ctx.moveTo(Math.cos(ray.angle) * innerR, Math.sin(ray.angle) * innerR);
            ctx.lineTo(Math.cos(ray.angle) * Math.min(58, outerR), Math.sin(ray.angle) * Math.min(58, outerR));
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3. Expanding razor-sharp concentric qi shockwave ring (frames 1..10)
        if (frame >= 1 && t < 0.78) {
          const ringT = (t - 0.05) / 0.73;
          const ringR = 12 + Math.pow(Math.max(0, ringT), 0.72) * 46;
          const ringAlpha = Math.sin(Math.min(1, Math.max(0, ringT)) * Math.PI) * 0.92;
          const ringW = Math.max(1.2, (1 - ringT) * 7.5);

          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${ringAlpha})`;
          ctx.shadowColor = 'rgba(255, 250, 235, 0.9)';
          ctx.shadowBlur = 7;
          ctx.lineWidth = ringW;
          if (ringT > 0.48) {
            // Breaks into painterly arc segments as it dissipates
            ctx.setLineDash([14 * (1 - ringT * 0.5), 9 + ringT * 10]);
          }
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(58, ringR), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 4. Painterly Guochao swirling ink-flame / spirit-cloud burst plumes (frames 1..14)
        if (frame >= 1 && frame <= 14) {
          const plumeEnvelope = Math.sin(Math.min(1, t) * Math.PI);
          for (const lobe of lobes) {
            const ang = lobe.angle + t * lobe.curl * 0.95;
            const dist = (6 + expand * 36) * lobe.speed;
            const px = cx + Math.cos(ang) * dist;
            const py = cy + Math.sin(ang) * dist;
            const baseR = (10 + Math.sin(t * Math.PI * 0.85) * 14) * lobe.sizeScale;
            const alpha = Math.min(0.95, plumeEnvelope * fade * 0.92);

            if (alpha <= 0.02) continue;

            // Sculpted painterly flame/cloud puff with luminous core and soft rim
            const puff = ctx.createRadialGradient(px, py, baseR * 0.08, px, py, baseR);
            puff.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
            puff.addColorStop(0.45, `rgba(255, 250, 236, ${alpha * 0.72})`);
            puff.addColorStop(0.78, `rgba(248, 244, 232, ${alpha * 0.28})`);
            puff.addColorStop(1.0, 'rgba(245, 240, 228, 0)');
            ctx.fillStyle = puff;
            ctx.beginPath();
            ctx.arc(px, py, baseR, 0, Math.PI * 2);
            ctx.fill();

            // Painterly curled brush-stroke crescent ridge on outer edge of plume
            ctx.save();
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.65})`;
            ctx.lineWidth = Math.max(1.0, 3.0 * (1 - t * 0.65));
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(px, py, baseR * 0.68, ang - 0.85, ang + 0.85);
            ctx.stroke();
            ctx.restore();
          }

          // Hollow inner blast cavity punch-out in mid-to-late frames for crisp ring silhouette
          if (t > 0.34) {
            const cavityT = (t - 0.34) / 0.66;
            const cavityR = 8 + cavityT * 30;
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            const hole = ctx.createRadialGradient(cx, cy, 0, cx, cy, cavityR);
            hole.addColorStop(0.0, `rgba(0, 0, 0, ${Math.min(0.95, cavityT * 1.15)})`);
            hole.addColorStop(0.65, `rgba(0, 0, 0, ${cavityT * 0.55})`);
            hole.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = hole;
            ctx.beginPath();
            ctx.arc(cx, cy, cavityR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // 5. Flying glowing spark embers & spirit motes drifting outward (frames 2..15)
        if (frame >= 2) {
          for (const e of embers) {
            const et = Math.max(0, t - e.phase * 0.45);
            const dist = Math.min(57, (12 + Math.pow(et, 0.78) * 52) * e.speed);
            const ex = cx + Math.cos(e.angle) * dist;
            const ey = cy + Math.sin(e.angle) * dist;
            const eAlpha = Math.max(0, (1 - t * 0.92)) * (frame === 15 ? 0.45 : 0.95);
            if (eAlpha <= 0.02) continue;
            const sr = Math.max(0.8, e.radius * (1 - t * 0.55));

            // Stretched streak early, crisp dot late
            ctx.save();
            ctx.strokeStyle = `rgba(255, 255, 255, ${eAlpha})`;
            ctx.fillStyle = `rgba(255, 255, 255, ${eAlpha})`;
            if (t < 0.55) {
              const tail = 5.5 * (1 - t);
              ctx.lineWidth = sr * 1.1;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(ex - Math.cos(e.angle) * tail, ey - Math.sin(e.angle) * tail);
              ctx.lineTo(ex, ey);
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.arc(ex, ey, sr, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }

        ctx.restore();
      }
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: false, srgb: true });
}

/**
 * 512x512 crystal-clear shattered glacier ice sheet (transparent bg)
 * with low-opacity translucent ice-glass interior (alpha 0.16–0.32 so carved stone shows through),
 * razor-sharp deep-sapphire/ice-white spiderweb fractures, angular beveled ice slabs,
 * and scattered outer crystal splinters — zero fuzzy blue cotton-ball silhouette!
 */
export function createFrostIceTexture(): THREE.CanvasTexture {
  const cacheKey = 'frost_ice_glacier_v2';
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 512;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const cx = size * 0.5;
      const cy = size * 0.5;
      const rand = mulberry32(0x46524f54);

      // Helper: sharply jagged faceted crystal outline (elongated slightly along X, never a round puff)
      const jaggedRadius = (a: number, base: number): number => {
        const stretch = 1.0 + 0.14 * Math.cos(a * 2 - 0.35);
        const facet =
          Math.sin(a * 3 + 0.8) * 0.17 +
          Math.cos(a * 5 - 1.1) * 0.14 +
          Math.sin(a * 8 + 2.1) * 0.08 +
          Math.cos(a * 13 - 0.5) * 0.045;
        return base * stretch * (1.0 + facet);
      };

      // 1. Whisper-thin glacial glass base wash (low alpha 0.16–0.28 so stone tiles gleam underneath!)
      ctx.save();
      ctx.beginPath();
      const rimPts = 36;
      for (let i = 0; i <= rimPts; i++) {
        const a = (i / rimPts) * Math.PI * 2;
        const r = jaggedRadius(a, 168);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const glassGrad = ctx.createRadialGradient(cx + 8, cy - 6, 12, cx, cy, 215);
      glassGrad.addColorStop(0.0, 'rgba(186, 234, 255, 0.28)');
      glassGrad.addColorStop(0.42, 'rgba(56, 189, 248, 0.22)');
      glassGrad.addColorStop(0.78, 'rgba(14, 116, 144, 0.14)');
      glassGrad.addColorStop(1.0, 'rgba(8, 72, 102, 0.0)');
      ctx.fillStyle = glassGrad;
      ctx.fill();
      ctx.restore();

      // 2. Angular oblique translucent crystal-glass slab shards (斜切不规则冰片轮廓)
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2 + (rand() - 0.5) * 0.45;
        const dist = i < 3 ? rand() * 30 : 38 + rand() * 92;
        const px = cx + Math.cos(a) * dist;
        const py = cy + Math.sin(a) * dist;
        const len = 44 + rand() * 68;
        const wid = 16 + rand() * 28;
        const rot = a + (rand() - 0.5) * 0.55;
        const fade = Math.max(0.18, 1 - dist / 215);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.beginPath();
        // Sharp oblique beveled crystal shard (5–6 angular facets)
        ctx.moveTo(-len * 0.52, -wid * 0.14);
        ctx.lineTo(-len * 0.12, -wid * 0.56);
        ctx.lineTo(len * 0.48, -wid * 0.24);
        ctx.lineTo(len * 0.58, wid * 0.18);
        ctx.lineTo(len * 0.06, wid * 0.52);
        ctx.lineTo(-len * 0.46, wid * 0.28);
        ctx.closePath();

        const shardGrad = ctx.createLinearGradient(-len * 0.5, -wid * 0.5, len * 0.5, wid * 0.5);
        shardGrad.addColorStop(0.0, `rgba(224, 248, 255, ${0.24 * fade})`);
        shardGrad.addColorStop(0.5, `rgba(56, 189, 248, ${0.14 * fade})`);
        shardGrad.addColorStop(1.0, `rgba(12, 74, 110, ${0.06 * fade})`);
        ctx.fillStyle = shardGrad;
        ctx.fill();

        // Sharp crystalline bevel rim on leading edge
        ctx.strokeStyle = `rgba(224, 248, 255, ${0.42 * fade})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Razor-sharp glacial spiderweb fracture network (深蓝/冰白冰川蛛网裂纹)
      const ox = cx + 8;
      const oy = cy - 6;
      const spokeCount = 10;
      const ringAnchors: [number, number][][] = [[], [], []];

      const strokeCrystalLine = (pts: [number, number][], width: number, alpha: number) => {
        if (pts.length < 2) return;
        ctx.save();
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';

        // Deep arctic-sapphire recessed ice fissure shadow
        ctx.strokeStyle = `rgba(7, 89, 133, ${Math.min(0.95, alpha * 0.95)})`;
        ctx.lineWidth = width + 1.8;
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + 1.1, pts[0][1] + 1.2);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 1.1, pts[i][1] + 1.2);
        ctx.stroke();

        // Bright cyan internal refraction line
        ctx.strokeStyle = `rgba(125, 211, 252, ${alpha * 0.85})`;
        ctx.lineWidth = width + 0.6;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Razor-sharp crystalline white specular facet edge (no blurry glow halo!)
        ctx.strokeStyle = `rgba(244, 252, 255, ${Math.min(1, alpha * 1.05)})`;
        ctx.lineWidth = Math.max(0.75, width * 0.62);
        ctx.beginPath();
        ctx.moveTo(pts[0][0] - 0.5, pts[0][1] - 0.5);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] - 0.5, pts[i][1] - 0.5);
        ctx.stroke();
        ctx.restore();
      };

      const drawFork = (
        sx: number,
        sy: number,
        angle: number,
        length: number,
        width: number,
        alpha: number,
        depth: number
      ) => {
        const segs = 4;
        const step = length / segs;
        let x = sx;
        let y = sy;
        let curA = angle;
        const pts: [number, number][] = [[x, y]];
        for (let s = 0; s < segs; s++) {
          curA += (rand() - 0.5) * 0.52;
          x += Math.cos(curA) * step * (0.75 + rand() * 0.42);
          y += Math.sin(curA) * step * (0.75 + rand() * 0.42);
          pts.push([x, y]);
          if (depth < 1 && s === 1 && rand() > 0.35) {
            const side = rand() > 0.5 ? 1 : -1;
            drawFork(x, y, curA + side * (0.48 + rand() * 0.38), length * 0.45, width * 0.65, alpha * 0.72, depth + 1);
          }
        }
        strokeCrystalLine(pts, width, alpha);
      };

      for (let i = 0; i < spokeCount; i++) {
        const baseA = (i / spokeCount) * Math.PI * 2 + (rand() - 0.5) * 0.30;
        const maxR = Math.min(226, jaggedRadius(baseA, 178) * (0.82 + rand() * 0.24));
        const segs = 6;
        let x = ox;
        let y = oy;
        let curA = baseA;
        const pts: [number, number][] = [[x, y]];

        for (let s = 1; s <= segs; s++) {
          curA += (rand() - 0.5) * 0.28;
          const stepLen = (maxR / segs) * (0.85 + rand() * 0.32);
          x += Math.cos(curA) * stepLen;
          y += Math.sin(curA) * stepLen;
          pts.push([x, y]);

          if (s === 1) ringAnchors[0].push([x, y]);
          if (s === 3) ringAnchors[1].push([x, y]);
          if (s === 4) ringAnchors[2].push([x, y]);

          if (s >= 2 && s <= 4 && rand() > 0.25) {
            const side = rand() > 0.5 ? 1 : -1;
            drawFork(x, y, curA + side * (0.42 + rand() * 0.45), maxR * (0.28 + rand() * 0.16), 1.4, 0.72, 0);
          }
        }
        strokeCrystalLine(pts, 2.1 + rand() * 0.7, 0.92);
      }

      // Cross-linking polygonal spiderweb fracture chords between radial spokes
      for (let ring = 0; ring < ringAnchors.length; ring++) {
        const anchors = ringAnchors[ring];
        const n = anchors.length;
        const lw = ring === 0 ? 1.55 : ring === 1 ? 1.3 : 1.0;
        const alpha = ring === 0 ? 0.85 : ring === 1 ? 0.68 : 0.44;
        for (let i = 0; i < n; i++) {
          if (ring === 2 && rand() > 0.58) continue; // Keep outer chords broken & irregular!
          const a = anchors[i];
          const b = anchors[(i + 1) % n];
          const mx = (a[0] + b[0]) * 0.5 + (rand() - 0.5) * 14;
          const my = (a[1] + b[1]) * 0.5 + (rand() - 0.5) * 14;
          strokeCrystalLine([a, [mx, my], b], lw, alpha);
        }
      }

      // 4. Scattered outer broken ice splinters & hairline rime streaks (natural scattered fade-out, no round edge)
      for (let i = 0; i < 26; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 128 + rand() * 98;
        const sx = cx + Math.cos(a) * dist;
        const sy = cy + Math.sin(a) * dist;
        if (sx < 16 || sx > size - 16 || sy < 16 || sy > size - 16) continue;
        const slen = 8 + rand() * 20;
        const sw = 3 + rand() * 7;
        const rot = a + (rand() - 0.5) * 0.8;
        const sa = Math.max(0.14, (1 - (dist - 120) / 118) * (0.42 + rand() * 0.35));

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(-slen * 0.5, 0);
        ctx.lineTo(-slen * 0.1, -sw * 0.5);
        ctx.lineTo(slen * 0.55, 0);
        ctx.lineTo(0, sw * 0.45);
        ctx.closePath();
        ctx.fillStyle = `rgba(186, 234, 255, ${sa * 0.55})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(240, 252, 255, ${sa * 0.9})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Crisp pinpoint crystal-glint highlights at fracture junctions
      const glintPts: [number, number][] = [[ox, oy], ...ringAnchors[0], ...ringAnchors[1]];
      for (const [gx, gy] of glintPts) {
        if (rand() > 0.72) continue;
        const sr = 3.0 + rand() * 4.5;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(-sr, 0);
        ctx.lineTo(sr, 0);
        ctx.moveTo(0, -sr);
        ctx.lineTo(0, sr);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.beginPath();
        ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Subtle outer-canvas edge safety fade ONLY near [224..250] so no splinter ever clips the quad border
      const [fadeCanvas, fCtx] = makeCanvas(size);
      if (fCtx) {
        const edgeFade = fCtx.createRadialGradient(cx, cy, 178, cx, cy, 248);
        edgeFade.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
        edgeFade.addColorStop(0.72, 'rgba(255, 255, 255, 0.78)');
        edgeFade.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
        fCtx.fillStyle = edgeFade;
        fCtx.fillRect(0, 0, size, size);

        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(fadeCanvas, 0, 0);
        ctx.restore();
      }
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: true, srgb: true });
}

/**
 * 512x512 sharp Guochao Sword-Array Seal (八方剑芒指向 + 细锐金纹圆环, transparent bg)
 * for Sky Sword Rain landing telegraphs and Hero cast-foot sword seals.
 */
export function createSwordSealTexture(colorCss = '#ffd566'): THREE.CanvasTexture {
  const cacheKey = `sword_seal_${colorCss}`;
  let canvas = canvasCache.get(cacheKey);
  if (!canvas) {
    const size = 512;
    const [c, ctx] = makeCanvas(size);
    canvas = c;
    if (ctx) {
      const cx = size * 0.5;
      const cy = size * 0.5;
      const [cr, cg, cb] = hexToRgb(colorCss);

      // 1. Subtle radiant sword-qi floor aura tinted to colorCss
      const aura = ctx.createRadialGradient(cx, cy, 12, cx, cy, 242);
      aura.addColorStop(0.0, `rgba(${Math.min(255, cr + 55)}, ${Math.min(255, cg + 55)}, ${Math.min(255, cb + 55)}, 0.30)`);
      aura.addColorStop(0.45, `rgba(${cr}, ${cg}, ${cb}, 0.14)`);
      aura.addColorStop(0.80, `rgba(${cr}, ${cg}, ${cb}, 0.05)`);
      aura.addColorStop(1.0, `rgba(${cr}, ${cg}, ${cb}, 0.0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 242, 0, Math.PI * 2);
      ctx.fill();

      const strokeRing = (r: number, lw: number, stroke: string, blur: number, alpha = 1, dash?: number[]) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.shadowColor = colorCss;
        ctx.shadowBlur = blur;
        if (dash) ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      // 2. Razor-thin concentric Guochao gilded rings (细锐金纹圆环)
      strokeRing(222, 3.4, colorCss, 12, 0.95);
      strokeRing(222, 1.3, '#ffffff', 4, 0.88);
      strokeRing(211, 1.6, colorCss, 6, 0.72);
      strokeRing(194, 1.4, colorCss, 4, 0.5, [6, 10]);
      strokeRing(134, 2.8, colorCss, 10, 0.9);
      strokeRing(134, 1.1, '#ffffff', 3, 0.82);
      strokeRing(120, 1.4, colorCss, 5, 0.58);
      strokeRing(48, 2.4, colorCss, 8, 0.88);
      strokeRing(48, 1.0, '#ffffff', 3, 0.85);

      // 4 sweeping outer Guochao blade-arc brackets along outer perimeter
      for (let i = 0; i < 4; i++) {
        const a0 = (i * Math.PI) / 2 + 0.22;
        const a1 = a0 + Math.PI / 2 - 0.44;
        ctx.save();
        ctx.strokeStyle = colorCss;
        ctx.shadowColor = colorCss;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, 232, a0, a1);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, 232, a0 + 0.06, a1 - 0.06);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Interlocking 8-point crisp sword-array geometric chord lines
      ctx.save();
      ctx.strokeStyle = colorCss;
      ctx.shadowColor = colorCss;
      ctx.shadowBlur = 6;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.58;
      for (const offset of [0, Math.PI / 4]) {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = offset + (i * Math.PI) / 2;
          const x = cx + Math.cos(a) * 184;
          const y = cy + Math.sin(a) * 184;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      // Fine compass ticks along r = 198..208
      ctx.save();
      ctx.strokeStyle = colorCss;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        if (i % 4 === 0) continue; // Keep space crisp around the 8 sword rays
        const inner = i % 2 === 0 ? 196 : 201;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * 209, cy + Math.sin(a) * 209);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Eight-Direction Piercing Sword-Rays (八方剑芒指向: 4 cardinal greatswords + 4 ordinal flying blades)
      for (let i = 0; i < 8; i++) {
        const isCardinal = i % 2 === 0;
        const a = (i * Math.PI) / 4;
        const baseR = isCardinal ? 54 : 74;
        const tipR = isCardinal ? 244 : 226;
        const guardR = isCardinal ? 134 : 134;
        const halfW = isCardinal ? 11.5 : 8.0;
        const guardW = isCardinal ? 24 : 16;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);

        // Blade outer aura polygon (needle-sharp spear/sword silhouette pointing outward)
        ctx.shadowColor = colorCss;
        ctx.shadowBlur = isCardinal ? 14 : 9;
        ctx.fillStyle = colorCss;
        ctx.beginPath();
        ctx.moveTo(baseR, 0);
        ctx.lineTo(guardR - 6, -halfW);
        ctx.lineTo(tipR - 26, -halfW * 0.45);
        ctx.lineTo(tipR, 0);
        ctx.lineTo(tipR - 26, halfW * 0.45);
        ctx.lineTo(guardR - 6, halfW);
        ctx.closePath();
        ctx.fill();

        // Swept Guochao crossguard wing notch at r = guardR
        ctx.beginPath();
        ctx.moveTo(guardR - 10, 0);
        ctx.lineTo(guardR + 4, -guardW);
        ctx.lineTo(guardR + 12, -guardW * 0.45);
        ctx.lineTo(guardR + 8, 0);
        ctx.lineTo(guardR + 12, guardW * 0.45);
        ctx.lineTo(guardR + 4, guardW);
        ctx.closePath();
        ctx.fill();

        // Blazing incandescent white inner sword spine
        ctx.fillStyle = '#fffef6';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.moveTo(baseR + 8, 0);
        ctx.lineTo(guardR, -halfW * 0.36);
        ctx.lineTo(tipR - 4, 0);
        ctx.lineTo(guardR, halfW * 0.36);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // 5. Blazing central 4-point celestial sword-star core
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowColor = colorCss;
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 34 : 11;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    canvasCache.set(cacheKey, canvas);
  }
  return finalizeTexture(canvas, { repeat: false, srgb: true });
}

// =============================================================================
// PHASE P0 SHARED PROCEDURAL GUOCHAO XIANXIA VFX TEXTURES (6 TEXTURES, 0 KB BUNDLE)
// =============================================================================

const sharedVfxTexCache = new Map<string, THREE.CanvasTexture>();

function makeRectCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = platform.createOffscreenCanvas(w, h) as unknown as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Offscreen 2D rect canvas unavailable');
  }
  return [canvas, canvas.getContext('2d')];
}

function cacheSharedVfxTexture(
  key: string,
  canvas: HTMLCanvasElement,
  options: { repeatS?: boolean; repeatT?: boolean; srgb?: boolean }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = options.repeatS ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = options.repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (options.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  sharedVfxTexCache.set(key, tex);
  return tex;
}

/** Deterministic periodic 2D hash for seamless tileable procedural noise */
function tileHash2(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = tileHash2(ix, iy, period, seed);
  const b = tileHash2(ix + 1, iy, period, seed);
  const c = tileHash2(ix, iy + 1, period, seed);
  const d = tileHash2(ix + 1, iy + 1, period, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicValueNoise(u, v, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.52;
    p *= 2;
  }
  return sum / Math.max(0.001, norm);
}

function periodicVoronoi(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let minD1 = 9;
  let minD2 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const jx = tileHash2(cx, cy, cells, seed + 11);
      const jy = tileHash2(cx, cy, cells, seed + 29);
      const d = Math.hypot(cx + jx - x, cy + jy - y);
      if (d < minD1) {
        minD2 = minD1;
        minD1 = d;
      } else if (d < minD2) {
        minD2 = d;
      }
    }
  }
  // Crisp Voronoi ridge/cell mask (0 at crack veins, 1 inside cell cores)
  return Math.min(1, Math.max(0, (minD2 - minD1) * 1.45));
}

/**
 * P0 Texture #1: Seamless Tileable VFX Noise & Erosion Flow Map (256x256 RGBA, RepeatWrapping)
 *  - R: Domain-warped curly smoke & flame tongues
 *  - G: Directional ink flying-white & spark streaks
 *  - B: Smooth UV flow distortion field
 *  - A: Voronoi cellular dissolve & frost/magma vein mask
 */
export function getVfxNoiseFlowTexture(): THREE.CanvasTexture {
  const key = 'p0_vfx_noise_flow_256';
  const existing = sharedVfxTexCache.get(key);
  if (existing) return existing;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Domain-warped curly flow for R
        const wx = periodicFbm(u, v, 4, 3, 101) - 0.5;
        const wy = periodicFbm(u, v, 4, 3, 211) - 0.5;
        const curl = periodicFbm(u + wx * 0.24, v + wy * 0.24, 6, 4, 307);
        // Stretched directional brush / spark fiber for G
        const streak = periodicFbm(u, v * 0.35 + wx * 0.08, 8, 3, 409);
        const crispStreak = Math.pow(Math.max(0, Math.min(1, (streak - 0.28) * 1.65)), 1.25);
        // Smooth distortion field for B
        const distort = periodicFbm(u, v, 4, 2, 521);
        // Voronoi cellular erosion + crack network for A
        const vor1 = periodicVoronoi(u + wx * 0.06, v + wy * 0.06, 6, 613);
        const vor2 = periodicVoronoi(u, v, 12, 719);
        const erosion = Math.min(1, Math.max(0, vor1 * 0.68 + vor2 * 0.32));

        const idx = (y * size + x) * 4;
        d[idx] = Math.round(curl * 255);
        d[idx + 1] = Math.round(crispStreak * 255);
        d[idx + 2] = Math.round(distort * 255);
        d[idx + 3] = Math.round(erosion * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  return cacheSharedVfxTexture(key, canvas, { repeatS: true, repeatT: true, srgb: false });
}

/**
 * P0 Texture #2: Xianxia Wild-Cursive Brush Ribbon Texture (256x128 RGBA, ClampToEdge)
 *  - R: Tapered calligraphy stroke silhouette with splayed dry-brush flying-white tail
 *  - G: Dense central ink/blade ridge
 *  - B: Splayed dry-bristle texture & trailing ink splatter drops
 */
export function getXianxiaBrushRibbonTexture(): THREE.CanvasTexture {
  const key = 'p0_xianxia_brush_ribbon_256x128';
  const existing = sharedVfxTexCache.get(key);
  if (existing) return existing;

  const w = 256;
  const h = 128;
  const [canvas, ctx] = makeRectCanvas(w, h);
  if (ctx) {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const rng = mulberry32(88421);

    // Pre-generate 16 organic dry-bristle filaments across V
    const bristles: { vCenter: number; vHalf: number; uStart: number; uEnd: number; weight: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const frac = i / 15;
      const spread = (frac - 0.5) * 0.78;
      bristles.push({
        vCenter: 0.5 + spread + (rng() - 0.5) * 0.04,
        vHalf: 0.018 + rng() * 0.036,
        uStart: 0.02 + Math.abs(spread) * 0.35 + rng() * 0.14,
        uEnd: 0.74 + (1 - Math.abs(spread)) * 0.23,
        weight: 0.55 + rng() * 0.45,
      });
    }

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const dv = (v - 0.5) * 2.0; // -1..1
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1); // 0 = frayed tail, 1 = sharp tip
        // Calligraphic width envelope: pointed blade tip at u=1, swelling belly at u=0.68, frayed tail at u=0
        const tipTaper = Math.pow(Math.max(0, Math.min(1, (1 - u) / 0.34)), 0.65);
        const tailTaper = Math.pow(Math.max(0, Math.min(1, u / 0.28)), 0.55);
        const belly = 0.32 + 0.52 * Math.sin(u * Math.PI * 0.92);
        const halfWidth = Math.min(0.88, belly * tipTaper * tailTaper);

        const n1 = periodicFbm(u * 1.5, v * 2.0, 6, 3, 911);
        const n2 = periodicFbm(u * 2.5, v * 5.0, 8, 2, 977);
        const distNorm = Math.abs(dv) / Math.max(0.03, halfWidth);

        // Main stroke body with rough dry-brush flying-white gaps toward tail
        let body = Math.max(0, Math.min(1, (1.0 - distNorm + (n1 - 0.48) * 0.42) * 2.1));
        const dryGaps = u < 0.55 ? (1 - u / 0.55) * 0.68 : 0.08;
        const flyingWhite = Math.max(0, Math.min(1, (n2 - dryGaps * 0.58) * 2.2));
        body *= 0.35 + 0.65 * flyingWhite;

        // Add explicit bristle fibers
        let bristleSum = 0;
        for (let i = 0; i < bristles.length; i++) {
          const b = bristles[i];
          if (u < b.uStart || u > b.uEnd) continue;
          const bdv = Math.abs(v - (b.vCenter + (n1 - 0.5) * 0.07));
          if (bdv < b.vHalf) {
            const bFade = Math.sin(((u - b.uStart) / Math.max(0.01, b.uEnd - b.uStart)) * Math.PI);
            bristleSum += (1 - bdv / b.vHalf) * bFade * b.weight;
          }
        }
        const silhouette = Math.min(1, Math.max(body, bristleSum * 0.85));
        // Razor core ridge along central spine
        const core = Math.max(0, Math.min(1, (1.0 - Math.abs(dv) / Math.max(0.02, halfWidth * 0.36)) * tipTaper * Math.min(1, u * 3.2)));
        const dryMask = Math.min(1, bristleSum * 0.9 + flyingWhite * silhouette * 0.4);

        const idx = (y * w + x) * 4;
        d[idx] = Math.round(silhouette * 255);
        d[idx + 1] = Math.round(core * 255);
        d[idx + 2] = Math.round(dryMask * 255);
        d[idx + 3] = Math.round(silhouette * 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    // Paint subtle flying ink splatter dots along edges (甩墨飞点)
    ctx.fillStyle = 'rgba(255, 140, 220, 0.85)';
    for (let i = 0; i < 24; i++) {
      const sx = (0.1 + rng() * 0.78) * w;
      const side = rng() > 0.5 ? 1 : -1;
      const sy = h * 0.5 + side * (0.24 + rng() * 0.22) * h;
      const r = 1.0 + rng() * 2.8;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.9, r * 0.75, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return cacheSharedVfxTexture(key, canvas, { repeatS: false, repeatT: false, srgb: false });
}

/**
 * P0 Texture #3: Anisotropic 4/8-Point Starburst Impact Flare (256x256 RGBA, ClampToEdge)
 * Razor-sharp needle rays + tight diamond core (zero muddy round blob!)
 */
export function getStarburstFlareTexture(): THREE.CanvasTexture {
  const key = 'p0_starburst_flare_256';
  const existing = sharedVfxTexCache.get(key);
  if (existing) return existing;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    // 1. Subtle tight inner glow (strictly compact r <= 52 so it never blobs)
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 56);
    coreGrad.addColorStop(0, 'rgba(255,255,255,1.0)');
    coreGrad.addColorStop(0.22, 'rgba(255,252,235,0.82)');
    coreGrad.addColorStop(0.55, 'rgba(255,235,190,0.22)');
    coreGrad.addColorStop(1, 'rgba(255,220,160,0.0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, size, size);

    // 2. Helper to draw razor-sharp tapered diamond light needles
    const drawNeedle = (angle: number, len: number, halfW: number, alpha: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(-len, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.32, `rgba(255,255,255,${(alpha * 0.55).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255,255,255,${alpha.toFixed(3)})`);
      grad.addColorStop(0.68, `rgba(255,255,255,${(alpha * 0.55).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(0, -halfW, len, 0);
      ctx.quadraticCurveTo(0, halfW, -len, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // Primary 4-point cross spears (extra long horizontal for cinematic anamorphic slice)
    drawNeedle(0, 124, 9.5, 0.96);
    drawNeedle(Math.PI / 2, 114, 8.2, 0.94);
    // Razor bright inner white filaments
    drawNeedle(0, 118, 3.2, 1.0);
    drawNeedle(Math.PI / 2, 108, 2.8, 1.0);
    // Secondary 45-degree diagonal spears (shorter, sharp 8-point accent)
    drawNeedle(Math.PI / 4, 72, 4.6, 0.68);
    drawNeedle(-Math.PI / 4, 72, 4.6, 0.68);
    drawNeedle(Math.PI / 4, 62, 1.6, 0.92);
    drawNeedle(-Math.PI / 4, 62, 1.6, 0.92);

    // 3. Crisp blazing diamond center heart
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(14, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(-14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  return cacheSharedVfxTexture(key, canvas, { repeatS: false, repeatT: false, srgb: true });
}

/**
 * P0 Texture #4: Dark Ink Scorch & Radial Impact Cracks Ground Map (256x256 RGBA, ClampToEdge)
 *  - R: Organic ragged ink-wash scorch underlay (zero hard circular boundary!)
 *  - G: Branching jagged fault cracks radiating from center
 *  - B: Scattered dark rock/ash debris ring
 */
export function getInkScorchGroundTexture(): THREE.CanvasTexture {
  const key = 'p0_ink_scorch_ground_256';
  const existing = sharedVfxTexCache.get(key);
  if (existing) return existing;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const ny = (y / (size - 1)) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const nx = (x / (size - 1)) * 2 - 1;
        const r = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);
        const warp = periodicFbm(x / size, y / size, 5, 3, 1201);
        const angNoise = Math.sin(ang * 5.0 + warp * 4.5) * 0.09 + Math.cos(ang * 9.0 - warp * 3.0) * 0.05;
        const radDist = r + angNoise + (warp - 0.5) * 0.24;
        // Organic ink scorch puddle (dense center, frayed brushstroke outer edge)
        const scorch = Math.max(0, Math.min(1, (0.86 - radDist) * 2.15)) * (0.62 + 0.38 * warp);
        const debris =
          r > 0.35 && r < 0.92
            ? Math.max(0, Math.min(1, (periodicFbm(x / size, y / size, 16, 2, 1303) - 0.62) * 3.8)) *
              (1 - Math.abs(r - 0.65) / 0.35)
            : 0;
        const idx = (y * size + x) * 4;
        d[idx] = Math.round(scorch * 255);
        d[idx + 1] = 0;
        d[idx + 2] = Math.round(debris * 255);
        d[idx + 3] = Math.round(Math.min(1, scorch + debris * 0.6) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    // Draw 9 jagged branching radial fault cracks into G channel via temporary canvas
    const [, cctx] = makeCanvas(size);
    if (cctx) {
      const rng = mulberry32(44197);
      const cx = size * 0.5;
      const cy = size * 0.5;
      cctx.lineCap = 'round';
      cctx.lineJoin = 'miter';
      for (let i = 0; i < 9; i++) {
        const baseA = (i / 9) * Math.PI * 2 + (rng() - 0.5) * 0.24;
        const maxR = size * (0.31 + rng() * 0.15);
        let px = cx + Math.cos(baseA) * 5;
        let py = cy + Math.sin(baseA) * 5;
        const segs = 6;
        for (let s = 1; s <= segs; s++) {
          const frac = s / segs;
          const jitter = (rng() - 0.5) * 0.34;
          const a = baseA + jitter * (1 - frac * 0.25);
          const nx = cx + Math.cos(a) * maxR * frac;
          const ny = cy + Math.sin(a) * maxR * frac;
          cctx.strokeStyle = `rgba(255,255,255,${(1 - frac * 0.58).toFixed(2)})`;
          cctx.lineWidth = Math.max(1.1, (1 - frac * 0.72) * 4.4);
          cctx.beginPath();
          cctx.moveTo(px, py);
          cctx.lineTo(nx, ny);
          cctx.stroke();

          // Secondary fork crack at mid-span
          if (s === 3 || s === 4) {
            const forkA = a + (rng() > 0.5 ? 1 : -1) * (0.45 + rng() * 0.35);
            const fl = 14 + rng() * 20;
            cctx.lineWidth = 1.6;
            cctx.beginPath();
            cctx.moveTo(nx, ny);
            cctx.lineTo(nx + Math.cos(forkA) * fl, ny + Math.sin(forkA) * fl);
            cctx.stroke();
          }
          px = nx;
          py = ny;
        }
      }
      // Merge crack mask into G and boost Alpha
      const cImg = cctx.getImageData(0, 0, size, size).data;
      const out = ctx.getImageData(0, 0, size, size);
      for (let p = 0; p < out.data.length; p += 4) {
        const crackVal = cImg[p];
        out.data[p + 1] = crackVal;
        out.data[p + 3] = Math.min(255, Math.max(out.data[p + 3], crackVal));
      }
      ctx.putImageData(out, 0, 0);
    }
  }
  return cacheSharedVfxTexture(key, canvas, { repeatS: false, repeatT: false, srgb: false });
}

/**
 * P0 Texture #5 (Art Director Addition): 2x2 Daoist Glyph & Ritual Atlas (512x512, ClampToEdge)
 * STRICTLY ZERO fillText()! 100% hand-crafted procedural brushwork curves:
 *  - (0,0) Top-Left:     Maoshan Cinnabar Talisman Core (三清符头 + 雷纹符身 + 螺旋符胆)
 *  - (1,0) Top-Right:    Han Nine-Fold Square Seal (汉印九叠篆方印, for Pantian Seal)
 *  - (0,1) Bottom-Left:  Chuci Cloud-Bird / Nuo Ritual Totem (楚辞云鸟 / 招魂幡图腾)
 *  - (1,1) Bottom-Right: Wild-Cursive Ink Splash (R) + Micro Cinnabar Chop Seal (G) + Star Notches (B)
 */
export function getDaoistGlyphAtlasTexture(): THREE.CanvasTexture {
  const key = 'p0_daoist_glyph_atlas_512';
  const existing = sharedVfxTexCache.get(key);
  if (existing) return existing;

  const size = 512;
  const q = 256;
  const [canvas, ctx] = makeCanvas(size);
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // --- Quadrant (0,0): Maoshan Cinnabar Talisman (茅山朱砂符胆) ---
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 220, 200, 0.96)';
    // Subtle aged paper silhouette inside R, vivid sigil inside G/A
    ctx.fillStyle = 'rgba(130, 0, 0, 0.52)';
    ctx.fillRect(54, 16, 148, 224);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 5;
    ctx.strokeRect(62, 24, 132, 208);

    // Three Daoist check-hooks crown (三勾符头)
    ctx.lineWidth = 8;
    for (let i = 0; i < 3; i++) {
      const gx = 92 + i * 36;
      ctx.beginPath();
      ctx.moveTo(gx - 10, 52);
      ctx.lineTo(gx, 66);
      ctx.lineTo(gx + 14, 42);
      ctx.stroke();
    }
    // Sweeping horizontal command bar
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(74, 84);
    ctx.quadraticCurveTo(128, 72, 182, 86);
    ctx.stroke();
    // Jagged thunder spine (曲折雷纹符身)
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(128, 82);
    ctx.lineTo(92, 114);
    ctx.lineTo(164, 128);
    ctx.lineTo(96, 152);
    ctx.lineTo(160, 166);
    ctx.lineTo(128, 188);
    ctx.stroke();
    // Coiled spiral core (螺旋敕胆)
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    for (let t = 0; t <= 36; t++) {
      const a = t * 0.42;
      const r = 4 + t * 0.92;
      const sx = 128 + Math.cos(a) * r;
      const sy = 152 + Math.sin(a) * r * 0.78;
      if (t === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    // Grounding trident tail
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(128, 188);
    ctx.lineTo(128, 224);
    ctx.moveTo(100, 206);
    ctx.lineTo(156, 206);
    ctx.stroke();
    ctx.restore();

    // --- Quadrant (1,0): Han Nine-Fold Square Seal (汉印九叠篆方印) ---
    ctx.save();
    ctx.translate(q, 0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    // Outer bold carved stone frame with corner notches
    ctx.lineWidth = 12;
    ctx.strokeRect(24, 24, 208, 208);
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 42, 172, 172);
    // Vertical center divider + nine-fold maze fretwork (symmetrical ancient seal carving)
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(128, 42);
    ctx.lineTo(128, 214);
    // Left half nine-fold serpentine strokes
    for (let row = 0; row < 4; row++) {
      const ry = 62 + row * 38;
      ctx.moveTo(56, ry);
      ctx.lineTo(114, ry);
      ctx.lineTo(114, ry + 18);
      ctx.lineTo(72, ry + 18);
      if (row < 3) {
        ctx.lineTo(72, ry + 38);
      }
    }
    // Right half mirrored nine-fold strokes
    for (let row = 0; row < 4; row++) {
      const ry = 62 + row * 38;
      ctx.moveTo(200, ry);
      ctx.lineTo(142, ry);
      ctx.lineTo(142, ry + 18);
      ctx.lineTo(184, ry + 18);
      if (row < 3) {
        ctx.lineTo(184, ry + 38);
      }
    }
    ctx.stroke();
    // Carved center talisman diamond
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.moveTo(128, 108);
    ctx.lineTo(146, 128);
    ctx.lineTo(128, 148);
    ctx.lineTo(110, 128);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // --- Quadrant (0,1): Chuci Cloud-Bird / Nuo Ritual Totem (楚辞云鸟/傩面图腾) ---
    ctx.save();
    ctx.translate(0, q);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 7;
    // Symmetrical sweeping bronze cloud-scrolls & celestial wings
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128, 66);
      ctx.bezierCurveTo(128 + dir * 48, 32, 128 + dir * 102, 54, 128 + dir * 94, 106);
      ctx.bezierCurveTo(128 + dir * 88, 142, 128 + dir * 42, 140, 128 + dir * 52, 110);
      ctx.stroke();

      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(128 + dir * 18, 146);
      ctx.bezierCurveTo(128 + dir * 82, 152, 128 + dir * 108, 198, 128 + dir * 64, 224);
      ctx.bezierCurveTo(128 + dir * 42, 232, 128 + dir * 24, 206, 128 + dir * 42, 192);
      ctx.stroke();
      ctx.lineWidth = 7;
    }
    // Central ritual diamond eye & vertical spirit spine
    ctx.beginPath();
    ctx.moveTo(128, 32);
    ctx.lineTo(128, 228);
    ctx.moveTo(128, 84);
    ctx.lineTo(156, 118);
    ctx.lineTo(128, 152);
    ctx.lineTo(100, 118);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // --- Quadrant (1,1): Wild-Cursive Ink Splash (R) + Cinnabar Leisure Seal (G) + Star Notches (B) ---
    ctx.save();
    ctx.translate(q, q);
    // Bold sweeping wild-cursive ink loop in R+A
    ctx.strokeStyle = 'rgba(255, 40, 40, 0.95)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(46, 86);
    ctx.bezierCurveTo(96, 26, 212, 42, 192, 116);
    ctx.bezierCurveTo(172, 186, 56, 198, 72, 134);
    ctx.bezierCurveTo(84, 92, 156, 120, 212, 188);
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(52, 198);
    ctx.quadraticCurveTo(132, 174, 216, 144);
    ctx.stroke();

    // Micro Cinnabar Leisure Chop Seal (朱砂闲章) in bottom-right encoded cleanly in G!
    ctx.fillStyle = 'rgba(40, 255, 40, 0.98)';
    ctx.fillRect(190, 192, 34, 34);
    ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    ctx.fillRect(196, 198, 22, 4);
    ctx.fillRect(205, 198, 4, 22);
    ctx.fillRect(196, 216, 22, 4);

    // Subtle astronomical star-compass ticks encoded in B
    ctx.strokeStyle = 'rgba(30, 30, 255, 0.95)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94);
      ctx.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114);
      ctx.stroke();
    }
    ctx.restore();
  }
  return cacheSharedVfxTexture(key, canvas, { repeatS: false, repeatT: false, srgb: false });
}

/**
 * P0 Texture #6 (Art Director Addition): Seamless Bronze Ornament & Chain Strip (256x128, U-Repeat)
 *  - R: Shang-Zhou Bronze Cloud-Thunder Fretwork (商周云雷回纹) carved height
 *  - G: 28-Mansion / 12-Branch Astronomical Ruler Ticks & Brushed Patina
 *  - B: Seamless Interlocking Bronze Chain / Braided Golden Rope silhouette (1 DC chain ribbons!)
 */
export function getBronzeOrnamentStripTexture(): THREE.CanvasTexture {
  const key = 'p0_bronze_ornament_strip_256x128';
  const existing = sharedVfxTexCache.get(key);
  if (existing) return existing;

  const w = 256;
  const h = 128;
  const [canvas, ctx] = makeRectCanvas(w, h);
  if (ctx) {
    // Draw R, G, B separately on temp canvases then pack cleanly into one RGBA texture
    const [, rCtx] = makeRectCanvas(w, h);
    const [, gCtx] = makeRectCanvas(w, h);
    const [, bCtx] = makeRectCanvas(w, h);

    // R channel: Cloud-thunder squared spiral fretwork (4 repeating tiles across 256px)
    if (rCtx) {
      rCtx.fillStyle = '#000';
      rCtx.fillRect(0, 0, w, h);
      rCtx.strokeStyle = '#fff';
      rCtx.lineWidth = 6;
      // Top & bottom carved bronze rim bands
      rCtx.beginPath();
      rCtx.moveTo(0, 14);
      rCtx.lineTo(w, 14);
      rCtx.moveTo(0, h - 14);
      rCtx.lineTo(w, h - 14);
      rCtx.stroke();

      // 4 repeating Yunlei (云雷纹) squared spirals
      rCtx.lineWidth = 5;
      const tileW = 64;
      for (let i = 0; i < 4; i++) {
        const ox = i * tileW;
        rCtx.beginPath();
        rCtx.moveTo(ox + 4, 96);
        rCtx.lineTo(ox + 4, 32);
        rCtx.lineTo(ox + 56, 32);
        rCtx.lineTo(ox + 56, 86);
        rCtx.lineTo(ox + 20, 86);
        rCtx.lineTo(ox + 20, 48);
        rCtx.lineTo(ox + 42, 48);
        rCtx.lineTo(ox + 42, 70);
        rCtx.lineTo(ox + 30, 70);
        rCtx.stroke();
      }
    }

    // G channel: 28-Mansion astronomical ruler ticks + brushed bronze patina grain
    if (gCtx) {
      gCtx.fillStyle = '#181818';
      gCtx.fillRect(0, 0, w, h);
      const rng = mulberry32(7331);
      gCtx.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 64; i++) {
        gCtx.fillRect(0, rng() * h, w, 1 + rng() * 1.5);
      }
      gCtx.strokeStyle = '#fff';
      // 32 precision ticks (every 4th is a major mansion pillar)
      for (let i = 0; i < 32; i++) {
        const tx = (i / 32) * w + 4;
        const major = i % 4 === 0;
        gCtx.lineWidth = major ? 3.5 : 1.5;
        gCtx.beginPath();
        gCtx.moveTo(tx, 10);
        gCtx.lineTo(tx, major ? 44 : 26);
        gCtx.moveTo(tx, h - 10);
        gCtx.lineTo(tx, h - (major ? 44 : 26));
        gCtx.stroke();
        if (major) {
          gCtx.fillStyle = '#fff';
          gCtx.beginPath();
          gCtx.arc(tx, h * 0.5, 4.2, 0, Math.PI * 2);
          gCtx.fill();
        }
      }
    }

    // B channel: Seamless interlocking bronze chain / braided golden rope links (4 links across 256px)
    if (bCtx) {
      bCtx.fillStyle = '#000';
      bCtx.fillRect(0, 0, w, h);
      bCtx.strokeStyle = '#fff';
      const linkW = 64;
      for (let i = -1; i <= 4; i++) {
        const cx = i * linkW + 32;
        // Wide outer oval chain link
        bCtx.lineWidth = 13;
        bCtx.beginPath();
        bCtx.ellipse(cx, h * 0.5, 28, 22, 0, 0, Math.PI * 2);
        bCtx.stroke();
        // Horizontal interlocking pin bridge
        bCtx.lineWidth = 10;
        bCtx.beginPath();
        bCtx.moveTo(cx + 12, h * 0.5);
        bCtx.lineTo(cx + linkW - 12, h * 0.5);
        bCtx.stroke();
      }
    }

    const rData = rCtx ? rCtx.getImageData(0, 0, w, h).data : null;
    const gData = gCtx ? gCtx.getImageData(0, 0, w, h).data : null;
    const bData = bCtx ? bCtx.getImageData(0, 0, w, h).data : null;
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < out.data.length; i += 4) {
      out.data[i] = rData ? rData[i] : 0;
      out.data[i + 1] = gData ? gData[i] : 0;
      out.data[i + 2] = bData ? bData[i] : 0;
      out.data[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
  }
  return cacheSharedVfxTexture(key, canvas, { repeatS: true, repeatT: false, srgb: false });
}
