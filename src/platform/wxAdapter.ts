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
      safeSetGlobalProp(c as any, 'addEventListener', () => {});
    }
    if (typeof (c as any).removeEventListener !== 'function') {
      safeSetGlobalProp(c as any, 'removeEventListener', () => {});
    }
    if (!(c as any).style) {
      safeSetGlobalProp(c as any, 'style', { width: '', height: '' });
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
 * Safely assigns a property on host globals (e.g. GameGlobal.window) without throwing
 * TypeError in strict mode when WeChat/Douyin base libraries define getter-only properties.
 */
function safeSetGlobalProp(target: Record<string, any>, key: string, value: unknown): void {
  try {
    const desc = Object.getOwnPropertyDescriptor(target, key);
    if (desc && !desc.writable && !desc.set) {
      return;
    }
    target[key] = value;
  } catch {
    // Ignore read-only host properties on WeChat/Douyin runtimes
  }
}

/**
 * Patches a WeChat/Douyin native Image object so BOTH Three.js r187 ImageLoader
 * (`addEventListener('load'/'error')` with proper `this` binding) AND direct
 * `img.onload = fn` / `img.onerror = fn` callers coexist without clobbering each other.
 */
function patchNativeImage(img: any): HTMLImageElement {
  if (!img || img.__wanfaPatched) return img;
  img.__wanfaPatched = true;
  const loadListeners: Array<(ev?: any) => void> = [];
  const errListeners: Array<(ev?: any) => void> = [];
  let directOnLoad: ((ev?: any) => void) | null = typeof img.onload === 'function' ? img.onload : null;
  let directOnError: ((ev?: any) => void) | null = typeof img.onerror === 'function' ? img.onerror : null;

  const dispatchLoad = (ev?: any) => {
    try {
      if (!img.complete) img.complete = true;
    } catch {
      // read-only property on some hosts
    }
    if (typeof directOnLoad === 'function') {
      try {
        directOnLoad.call(img, ev);
      } catch {
        // isolate listener error
      }
    }
    const snapshot = loadListeners.slice();
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i].call(img, ev);
    }
  };

  const dispatchError = (ev?: any) => {
    if (typeof directOnError === 'function') {
      try {
        directOnError.call(img, ev);
      } catch {
        // isolate listener error
      }
    }
    const snapshot = errListeners.slice();
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i].call(img, ev);
    }
  };

  img.onload = dispatchLoad;
  img.onerror = dispatchError;

  // Only intercept `img.onload = fn` via defineProperty when the host exposes a prototype setter
  // (WebKit/V8 native Image). On plain-property mini-game objects, keep `img.onload = dispatchLoad`
  // untouched so C++ host lookup always invokes `dispatchLoad` (uiAtlasLoader uses addEventListener).
  try {
    const proto = Object.getPrototypeOf(img);
    const protoLoadDesc = proto ? Object.getOwnPropertyDescriptor(proto, 'onload') : undefined;
    const protoErrDesc = proto ? Object.getOwnPropertyDescriptor(proto, 'onerror') : undefined;
    if (protoLoadDesc?.set && protoLoadDesc.configurable !== false) {
      Object.defineProperty(img, 'onload', {
        configurable: true,
        enumerable: true,
        get: () => directOnLoad,
        set: (fn: ((ev?: any) => void) | null) => {
          directOnLoad = typeof fn === 'function' ? fn : null;
        },
      });
      protoLoadDesc.set.call(img, dispatchLoad);
    }
    if (protoErrDesc?.set && protoErrDesc.configurable !== false) {
      Object.defineProperty(img, 'onerror', {
        configurable: true,
        enumerable: true,
        get: () => directOnError,
        set: (fn: ((ev?: any) => void) | null) => {
          directOnError = typeof fn === 'function' ? fn : null;
        },
      });
      protoErrDesc.set.call(img, dispatchError);
    }
  } catch {
    // Fallback if host Image locks property definitions
  }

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
    safeSetGlobalProp(g, 'window', g);
  }
  if (typeof g.self === 'undefined') {
    safeSetGlobalProp(g, 'self', g);
  }

  safeSetGlobalProp(g.window, 'innerWidth', metrics.width);
  safeSetGlobalProp(g.window, 'innerHeight', metrics.height);
  safeSetGlobalProp(g.window, 'devicePixelRatio', metrics.pixelRatio);
  if (typeof g.window.addEventListener !== 'function') {
    safeSetGlobalProp(g.window, 'addEventListener', () => {});
  }
  if (typeof g.window.removeEventListener !== 'function') {
    safeSetGlobalProp(g.window, 'removeEventListener', () => {});
  }

  // Performance.now fallback for constrained JS engines
  if (!g.performance || typeof g.performance.now !== 'function') {
    const startMs = Date.now();
    safeSetGlobalProp(g, 'performance', {
      now: () => Date.now() - startMs,
    });
  }

  // Minimal AbortController polyfill if absent (Three.js r187 FileLoader/ImageLoader safety)
  if (typeof g.AbortController === 'undefined') {
    safeSetGlobalProp(
      g,
      'AbortController',
      class MiniAbortController {
        public signal = { aborted: false, addEventListener: () => {}, removeEventListener: () => {} };
        public abort(): void {
          this.signal.aborted = true;
        }
      }
    );
  }

  // Bridge Image constructor & document.createElementNS for THREE.TextureLoader / ImageLoader
  if (typeof sdk.createImage === 'function') {
    if (typeof g.Image === 'undefined') {
      safeSetGlobalProp(g, 'Image', function NativeImage() {
        return patchNativeImage(sdk.createImage!());
      });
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
      if (c && !c.style) safeSetGlobalProp(c, 'style', { width: '', height: '' });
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
    safeSetGlobalProp(g, 'document', {
      createElement: createNativeElement,
      createElementNS: (_ns: string, tagName: string) => createNativeElement(tagName),
      getElementById: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
      documentElement: { style: {} },
      body: { appendChild: () => {}, removeChild: () => {}, style: {} },
    });
  } else {
    if (typeof g.document.createElementNS !== 'function') {
      safeSetGlobalProp(g.document, 'createElementNS', (_ns: string, tagName: string) => createNativeElement(tagName));
    } else {
      // WeChat DevTools exposes a real frozen #<HTMLDocument> whose <img> already supports addEventListener.
      // Only attempt wrapping when a probed element actually lacks addEventListener, and guard with safeSetGlobalProp!
      let needsImgWrap = false;
      try {
        const probe = g.document.createElementNS('http://www.w3.org/1999/xhtml', 'img');
        needsImgWrap = Boolean(probe && typeof probe.addEventListener !== 'function');
      } catch {
        needsImgWrap = false;
      }
      if (needsImgWrap) {
        const origCreateNS = g.document.createElementNS.bind(g.document);
        safeSetGlobalProp(g.document, 'createElementNS', (ns: string, tagName: string) => {
          const el = origCreateNS(ns, tagName);
          const tag = String(tagName || '').toLowerCase();
          return tag === 'img' || tag === 'image' ? patchNativeImage(el) : el;
        });
      }
    }
    if (typeof g.document.createElement !== 'function') {
      safeSetGlobalProp(g.document, 'createElement', createNativeElement);
    } else {
      let needsCreateImgWrap = false;
      try {
        const probe = g.document.createElement('img');
        needsCreateImgWrap = Boolean(probe && typeof probe.addEventListener !== 'function');
      } catch {
        needsCreateImgWrap = false;
      }
      if (needsCreateImgWrap) {
        const origCreate = g.document.createElement.bind(g.document);
        safeSetGlobalProp(g.document, 'createElement', (tagName: string) => {
          const el = origCreate(tagName);
          const tag = String(tagName || '').toLowerCase();
          return tag === 'img' || tag === 'image' ? patchNativeImage(el) : el;
        });
      }
    }
  }

  // Forward requestAnimationFrame / cancelAnimationFrame if only exposed on mainCanvas
  if (typeof g.requestAnimationFrame !== 'function' && typeof (mainCanvas as any).requestAnimationFrame === 'function') {
    safeSetGlobalProp(g, 'requestAnimationFrame', (cb: FrameRequestCallback) => (mainCanvas as any).requestAnimationFrame(cb));
  }
  if (typeof g.cancelAnimationFrame !== 'function' && typeof (mainCanvas as any).cancelAnimationFrame === 'function') {
    safeSetGlobalProp(g, 'cancelAnimationFrame', (id: number) => (mainCanvas as any).cancelAnimationFrame(id));
  }

  sdk.setKeepScreenOn?.({ keepScreenOn: true });
}

installNativeRuntimeShims();
