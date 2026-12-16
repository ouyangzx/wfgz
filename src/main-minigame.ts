// LINE 1: Lock sole onscreen canvas & install WeChat/Douyin shims BEFORE Three.js loads!
import { hasWebGL2Support, mainCanvas } from './platform/wxAdapter';

import * as THREE from 'three';
import { analytics } from './platform/analytics';
import { platform } from './platform/minigame';
import { sectMeta } from './xianxia/core/sectMeta';
import { Xianxia3DEngine } from './xianxia/engine';
import { CanvasUiManager } from './xianxia/uiCanvas/CanvasUiManager';

/**
 * 《万法归宗》 Zero-DOM Native Mini-Game Entry (9:16 Portrait · Pure IAA).
 *
 * Supports two runtime modes:
 *  1. Gate 0.5 WebGL2 Smoke Mode (`globalThis.__WANFA_SMOKE_TEST__ = true`):
 *     Verifies Three.js r187 WebGL2 + InstancedMesh + ShaderMaterial + CanvasTexture on real iOS/Android devices
 *     before booting the full simulation.
 *  2. Full Zero-DOM Portrait Combat & 4-Screen Canvas UI Mode (default):
 *     - New players (`runsPlayed === 0`): Zero-Lobby First Session straight into Chapter 1 with full Combat HUD.
 *     - Returning players (`runsPlayed > 0`): Live 3D Sword Immortal Portrait Lobby with 3-button dock.
 */

const g = globalThis as unknown as {
  __WANFA_SMOKE_TEST__?: boolean;
  __WANFA_MINIGAME_ENGINE__?: Xianxia3DEngine;
  __WANFA_MINIGAME_UI__?: CanvasUiManager;
};

function runGate05SmokeTest(): void {
  const vp = platform.getViewportMetrics();
  console.log('[Gate 0.5] Starting Three.js r187 WebGL2 smoke test:', {
    platform: platform.kind,
    width: vp.width,
    height: vp.height,
    pixelRatio: vp.pixelRatio,
  });

  const renderer = new THREE.WebGLRenderer({
    canvas: mainCanvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(1.5, vp.pixelRatio));
  renderer.setSize(vp.width, vp.height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x09161d);
  const camera = new THREE.PerspectiveCamera(46, vp.width / Math.max(1, vp.height), 0.5, 100);
  camera.position.set(0, 6, 12);
  camera.lookAt(0, 0, 0);

  // 1. Verify CanvasTexture (2D offscreen -> WebGL texture upload)
  const off = platform.createOffscreenCanvas(128, 128) as unknown as HTMLCanvasElement | null;
  let canvasTex: THREE.CanvasTexture | null = null;
  if (off) {
    const ctx = off.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f2933';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#ffd566';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 112, 112);
      ctx.fillStyle = '#7ef9ff';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('万法通行', 64, 64);
    }
    canvasTex = new THREE.CanvasTexture(off);
    canvasTex.colorSpace = THREE.SRGBColorSpace;
  }

  // 2. Verify custom ShaderMaterial + InstancedMesh (120 instances in 1 DrawCall)
  const instGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
  const instMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: canvasTex },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vId;
      void main() {
        vUv = uv;
        vId = float(gl_InstanceID);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vId;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float glow = 0.7 + 0.3 * sin(uTime * 3.0 + vId * 0.25);
        gl_FragColor = vec4(tex.rgb * glow, 1.0);
      }
    `,
  });

  const count = 120;
  const instMesh = new THREE.InstancedMesh(instGeo, instMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const ring = 2.2 + (i % 5) * 1.1;
    dummy.position.set(Math.cos(angle) * ring, ((i % 7) - 3) * 0.45, Math.sin(angle) * ring);
    dummy.rotation.set(i * 0.1, i * 0.2, 0);
    dummy.updateMatrix();
    instMesh.setMatrixAt(i, dummy.matrix);
  }
  instMesh.instanceMatrix.needsUpdate = true;
  scene.add(instMesh);

  let frames = 0;
  let lastLog = performance.now();
  const tick = (ts: number) => {
    instMat.uniforms.uTime.value = ts * 0.001;
    instMesh.rotation.y = ts * 0.0007;
    renderer.render(scene, camera);
    frames += 1;
    const now = performance.now();
    if (now - lastLog >= 1000) {
      const fps = Math.round((frames * 1000) / Math.max(1, now - lastLog));
      console.log(`[Gate 0.5 PASS] Three r187 WebGL2 OK | FPS=${fps} | DC=${renderer.info.render.calls}`);
      frames = 0;
      lastLog = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function bootstrapMiniGame(): void {
  const launchStart = performance.now();
  const launchQuery = platform.getLaunchQuery();
  analytics.track('app_launch', {
    device_tier: platform.kind === 'web' ? 'web_preview' : 'mobile_native',
    channel: launchQuery.channel || platform.kind,
    share_inviter: launchQuery.inviterOpenId,
    platform: platform.kind,
  });

  if (!hasWebGL2Support(mainCanvas)) {
    analytics.track('webgl_unsupported', { platform: platform.kind });
    analytics.flushRemote(true);
    console.error('[WanfaMiniGame] 当前设备基础库暂不支持 WebGL2，请升级微信/抖音客户端后重试。');
    const ctx2d = mainCanvas.getContext?.('2d');
    if (ctx2d) {
      const vpFail = platform.getViewportMetrics();
      mainCanvas.width = vpFail.width;
      mainCanvas.height = vpFail.height;
      ctx2d.fillStyle = '#09161d';
      ctx2d.fillRect(0, 0, vpFail.width, vpFail.height);
      ctx2d.fillStyle = '#ffd566';
      ctx2d.font = 'bold 18px sans-serif';
      ctx2d.textAlign = 'center';
      ctx2d.fillText('请升级微信/抖音至最新版以开启仙侠战场', vpFail.width * 0.5, vpFail.height * 0.5);
    }
    return;
  }

  if (g.__WANFA_SMOKE_TEST__) {
    runGate05SmokeTest();
    return;
  }

  // Create offscreen 2D HUD canvas (composited orthogonally onto mainCanvas in miniGameNative mode)
  const vp = platform.getViewportMetrics();
  const hudCanvas = platform.createOffscreenCanvas(vp.width, vp.height) as unknown as HTMLCanvasElement | null;
  if (!hudCanvas) {
    throw new Error('[main-minigame] Offscreen 2D HUD canvas unavailable');
  }

  // Background silent subpackage load with explicit latency & success telemetry (never blocks first combat frame)
  const subpkgChannel = launchQuery.channel || platform.kind;
  analytics.track('res_load_start', { channel: subpkgChannel, device_tier: platform.kind });
  const subpkgStart = performance.now();
  const trackSubpkg = (name: string): Promise<boolean> => {
    const t0 = performance.now();
    return platform.loadSubpackage(name).then((ok) => {
      analytics.track('subpackage_load', {
        name,
        ok,
        duration_ms: Math.round(performance.now() - t0),
      });
      return ok;
    });
  };
  void Promise.all([trackSubpkg('vfx_pbr'), trackSubpkg('meta_art')]).then(() => {
    analytics.track('res_load_done', {
      duration_ms: Math.round(performance.now() - subpkgStart),
      device_tier: platform.kind,
      channel: subpkgChannel,
    });
  });

  // Phase 2 Zero-DOM 9:16 Canvas 2D UI Engine (Screen 1 Lobby / Screen 2 HUD / Screen 3 Level-Up / Screen 4 Modals)
  const ui = new CanvasUiManager();
  const isFirstSession = sectMeta.getProfile().runsPlayed === 0;

  const engine = new Xianxia3DEngine(
    mainCanvas,
    hudCanvas,
    {
      onHudUpdate: (hud) => {
        ui.onHudUpdate(hud);
      },
      onToast: (msg) => {
        ui.showToast(msg);
      },
      onBossAppear: (bossName, bossElement, weakness, _traitHint, bossId) => {
        ui.showBossWarning(bossName, bossElement, weakness, bossId);
      },
      onLevelUpChoices: (choices) => {
        ui.openLevelUpChoices(choices);
      },
      onBranchEvolution: (slotKey, branches) => {
        ui.openBranchEvolution(slotKey, branches);
      },
      onStageForkChoices: (options) => {
        ui.openStageFork(options);
      },
      onGameOver: (kills, wave, realmName, _bossKills, _maxCausalCombo, earnedStones) => {
        ui.openGameOver(kills, wave, realmName, earnedStones);
      },
      onVictory: (info) => {
        ui.openVictory(info);
      },
    },
    isFirstSession, // Zero-Lobby First Session for new players; Lobby diorama for returning players
    {
      miniGameNative: true,
      forcePortraitCamera: true,
      onPointerIntercept: (phase, x, y, id) => ui.handlePointer(phase, x, y, id),
      onAfterRender: (renderer) => ui.render(renderer),
      shouldUnpauseOnContextRestored: () => !ui.isModalBlockingCombat(),
    }
  );

  ui.attachEngine(engine);
  // Show brief 9:16 Splash Keyart + Gold Calligraphy Logo (disposes VRAM immediately upon entering Battle/Lobby!)
  ui.openBootSplash(isFirstSession ? 'combat' : 'lobby');

  if (platform.kind !== 'web' && engine.getQualityPreset() === 'high') {
    engine.setQualityPreset('medium');
  }

  // PERF-02 & UI-09: Suspend RAF/WebGL completely on hide (prevents iOS Metal background kill) and respect modal lock on show
  analytics.startHeartbeat(platform.kind);
  platform.onLifecycle({
    onHide: () => {
      analytics.pauseHeartbeat();
      ui.cancelActivePointer();
      engine.suspendRendering();
    },
    onShow: () => {
      analytics.resumeHeartbeat();
      engine.resumeRendering(!ui.isModalBlockingCombat());
    },
  });

  g.__WANFA_MINIGAME_ENGINE__ = engine;
  g.__WANFA_MINIGAME_UI__ = ui;
  analytics.track('first_frame_rendered', {
    duration_ms: Math.round(performance.now() - launchStart),
    device_tier: engine.getQualityPreset(),
    channel: launchQuery.channel || platform.kind,
  });
}

bootstrapMiniGame();
