/**
 * Zero-DOM Native Mini-Game Runtime Adapter for WeChat (`wx`) & Douyin (`tt`).
 *
 * CRITICAL INVARIANT:
 * This module MUST be imported as line 1 of `src/main-minigame.ts` BEFORE Three.js or any texture/asset module.
 * WeChat/Douyin return the sole onscreen canvas ONLY on the very first `sdk.createCanvas()` call.
 * Claiming and locking `mainCanvas` here guarantees procedural textures can never steal the onscreen surface.
 */

import { platform } from './minigame';

interface NativeHostSdk {
  createCanvas?: () => HTMLCanvasElement;
  createImage?: () => HTMLImageElement;
  getWindowInfo?: () => { windowWidth: number; windowHeight: number; pixelRatio: number };
  getSystemInfoSync?: () => { windowWidth: number; windowHeight: number; pixelRatio: number };
  setKeepScreenOn?: (opts: { keepScreenOn: boolean }) => void;
  onShow?: (cb: (res?: { query?: Record<string, unknown> }) => void) => void;
  onHide?: (cb: () => void) => void;
}

const g = globalThis as unknown as Record<string, any>;
const sdk: NativeHostSdk | null =
  typeof g.tt !== 'undefined' && g.tt
    ? (g.tt as NativeHostSdk)
    : typeof g.wx !== 'undefined' && g.wx
      ? (g.wx as NativeHostSdk)
      : null;

function createOrClaimMainCanvas(): HTMLCanvasElement {
  if (sdk && typeof sdk.createCanvas === 'function') {
    const c = sdk.createCanvas();
    // Provide no-op DOM methods expected by Three.js WebGLRenderer on mini-game Canvas objects
    if (typeof (c as any).addEventListener !== 'function') {
      (c as any).addEventListener = () => {};
    }
    if (typeof (c as any).removeEventListener !== 'function') {
      (c as any).removeEventListener = () => {};
    }
    if (!(c as any).style) {
      (c as any).style = { width: '', height: '' };
    }
    platform.registerMainCanvas(c);
    return c;
  }

  // Fallback for Chrome 390x844 local preview/debug of main-minigame.ts
  if (typeof document !== 'undefined') {
    const existing = document.getElementById('minigame-main-canvas') as HTMLCanvasElement | null;
    if (existing) {
      platform.registerMainCanvas(existing);
      return existing;
    }
    const c = document.createElement('canvas');
    c.id = 'minigame-main-canvas';
    c.style.position = 'fixed';
    c.style.inset = '0';
    c.style.width = '100%';
    c.style.height = '100%';
    c.style.display = 'block';
    c.style.touchAction = 'none';
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';
    document.body.style.background = '#09161d';
    document.body.appendChild(c);
    platform.registerMainCanvas(c);
    return c;
  }

  throw new Error('[wxAdapter] Neither mini-game SDK nor browser DOM is available');
}

/** Sole onscreen WebGL canvas locked immediately on module evaluation. */
export const mainCanvas: HTMLCanvasElement = createOrClaimMainCanvas();

/**
 * Patches a WeChat/Douyin native Image object so Three.js r187 ImageLoader
 * receives proper `this` binding (`fn.call(img, ev)`) and multi-listener support.
 */
function patchNativeImage(img: any): HTMLImageElement {
  if (!img || img.__wanfaPatched) return img;
  img.__wanfaPatched = true;
  const loadListeners: Array<(ev?: any) => void> = [];
  const errListeners: Array<(ev?: any) => void> = [];

  img.onload = (ev?: any) => {
    try {
      if (!img.complete) img.complete = true;
    } catch {
      // read-only property on some hosts
    }
    const snapshot = loadListeners.slice();
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i].call(img, ev);
    }
  };
  img.onerror = (ev?: any) => {
    const snapshot = errListeners.slice();
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i].call(img, ev);
    }
  };
  img.addEventListener = (ev: string, fn: (e?: any) => void) => {
    if (typeof fn !== 'function') return;
    if (ev === 'load' && !loadListeners.includes(fn)) loadListeners.push(fn);
    else if (ev === 'error' && !errListeners.includes(fn)) errListeners.push(fn);
  };
  img.removeEventListener = (ev: string, fn: (e?: any) => void) => {
    const arr = ev === 'load' ? loadListeners : ev === 'error' ? errListeners : null;
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  };
  return img as HTMLImageElement;
}

/**
 * Probes WebGL2 context availability before Three.js r187 constructs WebGLRenderer.
 */
export function hasWebGL2Support(canvas: HTMLCanvasElement): boolean {
  try {
    // Match WebGLRenderer attributes so the first getContext() call does NOT freeze antialias:true (4x MSAA) on mobile!
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
    });
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Installs minimal Three.js r187 runtime shims on WeChat / Douyin JSCore/V8
 * (Image, document.createElementNS, window, performance, AbortController, RAF).
 */
export function installNativeRuntimeShims(): void {
  if (!sdk) return;

  const metrics = platform.getViewportMetrics();

  if (typeof g.window === 'undefined') {
    g.window = g;
  }
  if (typeof g.self === 'undefined') {
    g.self = g;
  }

  g.window.innerWidth = metrics.width;
  g.window.innerHeight = metrics.height;
  g.window.devicePixelRatio = metrics.pixelRatio;
  if (typeof g.window.addEventListener !== 'function') {
    g.window.addEventListener = () => {};
  }
  if (typeof g.window.removeEventListener !== 'function') {
    g.window.removeEventListener = () => {};
  }

  // Performance.now fallback for constrained JS engines
  if (!g.performance || typeof g.performance.now !== 'function') {
    const startMs = Date.now();
    g.performance = {
      now: () => Date.now() - startMs,
    };
  }

  // Minimal AbortController polyfill if absent (Three.js r187 FileLoader/ImageLoader safety)
  if (typeof g.AbortController === 'undefined') {
    g.AbortController = class MiniAbortController {
      public signal = { aborted: false, addEventListener: () => {}, removeEventListener: () => {} };
      public abort(): void {
        this.signal.aborted = true;
      }
    };
  }

  // Bridge Image constructor & document.createElementNS for THREE.TextureLoader / ImageLoader
  if (typeof sdk.createImage === 'function') {
    if (typeof g.Image === 'undefined') {
      g.Image = function NativeImage() {
        return patchNativeImage(sdk.createImage!());
      };
    }
  }

  const createNativeElement = (tagName: string): any => {
    const tag = String(tagName || '').toLowerCase();
    if (tag === 'img' || tag === 'image') {
      if (typeof sdk.createImage === 'function') {
        return patchNativeImage(sdk.createImage());
      }
    }
    if (tag === 'canvas') {
      const c = platform.createOffscreenCanvas(256, 256) as any;
      if (c && !c.style) c.style = { width: '', height: '' };
      return c;
    }
    return {
      tagName: tag.toUpperCase(),
      style: {},
      addEventListener: () => {},
      removeEventListener: () => {},
      setAttribute: () => {},
      appendChild: () => {},
      removeChild: () => {},
    };
  };

  if (typeof g.document === 'undefined') {
    g.document = {
      createElement: createNativeElement,
      createElementNS: (_ns: string, tagName: string) => createNativeElement(tagName),
      getElementById: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
      documentElement: { style: {} },
      body: { appendChild: () => {}, removeChild: () => {}, style: {} },
    };
  } else {
    if (typeof g.document.createElementNS !== 'function') {
      g.document.createElementNS = (_ns: string, tagName: string) => createNativeElement(tagName);
    }
    if (typeof g.document.createElement !== 'function') {
      g.document.createElement = createNativeElement;
    }
  }

  // Forward requestAnimationFrame / cancelAnimationFrame if only exposed on mainCanvas
  if (typeof g.requestAnimationFrame !== 'function' && typeof (mainCanvas as any).requestAnimationFrame === 'function') {
    g.requestAnimationFrame = (cb: FrameRequestCallback) => (mainCanvas as any).requestAnimationFrame(cb);
  }
  if (typeof g.cancelAnimationFrame !== 'function' && typeof (mainCanvas as any).cancelAnimationFrame === 'function') {
    g.cancelAnimationFrame = (id: number) => (mainCanvas as any).cancelAnimationFrame(id);
  }

  sdk.setKeepScreenOn?.({ keepScreenOn: true });
}

installNativeRuntimeShims();
