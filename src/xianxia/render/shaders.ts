import * as THREE from 'three';
import type { DunhuangTriad } from './palette';
import { getVfxPbrTexturePack } from './assets';
import {
  getBronzeOrnamentStripTexture,
  getDaoistGlyphAtlasTexture,
  getVfxNoiseFlowTexture,
} from './textures';

/**
 * 1. Animated 2D FBM Flame Vortex Shader:
 * Scrolling multi-octave noise flames with rising tongues, black-crimson outer edges,
 * bright gold mid-flames, HDR white-hot inner core (catches UnrealBloom), and alpha dissolve.
 */
export function createFlameVortexShaderMaterial(
  primaryHex: number,
  secondaryHex: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.92 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          val += amp * vnoise(p);
          p = rot * p * 2.05 + vec2(1.7, 9.2);
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        // Helical upward-scrolling noise coordinates for swirling Xianxia flame tongues
        vec2 uvA = vec2(vUv.x * 5.0 + vUv.y * 1.4 - uTime * 1.25, vUv.y * 3.4 - uTime * 3.4);
        vec2 uvB = vec2(vUv.x * 8.0 - vUv.y * 0.9 + uTime * 0.85, vUv.y * 5.6 - uTime * 4.8);
        float n1 = fbm(uvA);
        float n2 = fbm(uvB);
        float n = n1 * 0.65 + n2 * 0.35;

        // Vertical flame silhouette: strong hot base, licking dissolved flame tips at top
        float baseMask = smoothstep(0.0, 0.14, vUv.y);
        float topDissolve = smoothstep(1.04, 0.28, vUv.y + (n - 0.52) * 0.72);
        float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.35);
        float flame = baseMask * topDissolve * smoothstep(0.24, 0.92, n * 1.22);

        float alpha = flame * (0.55 + 0.45 * edgeSoft) * uOpacity;
        if (alpha < 0.025) discard;

        // Dark-red -> crimson primary -> bright gold secondary -> warm HDR incandescent flame core
        vec3 darkEmber = uPrimary * 0.22;
        vec3 midFlame = mix(darkEmber, uPrimary * 1.05, smoothstep(0.08, 0.44, flame));
        vec3 goldFlame = mix(midFlame, uSecondary * 1.18, smoothstep(0.42, 0.78, flame));
        vec3 hotCore = vec3(1.28, 1.06, 0.68);
        vec3 col = mix(goldFlame, hotCore, smoothstep(0.76, 0.98, flame));

        gl_FragColor = vec4(col, alpha * 0.64);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 2. Crystalline Hexagonal Fresnel Shield Shader:
 * Transparent center, razor-bright glowing Fresnel edges, animated hex crystal lattice,
 * and energy pulses. Works on both regular Mesh (Boss Shield) and InstancedMesh (Frozen Ice Cages)!
 */
export function createFresnelShieldShaderMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.88 },
      uCrack: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 localPos = vec4(position, 1.0);
        vec3 n = normal;

        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          n = mat3(instanceMatrix) * n;
        #endif

        vNormal = normalize(normalMatrix * n);
        vec4 mvPos = modelViewMatrix * localPos;
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uCrack;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      // Crisp 2D hexagonal distance field (returns 0 on hex border, >0 inside cell)
      float hexEdgeDist(vec2 p) {
        p *= 1.1547; // 2 / sqrt(3)
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
        return 0.5 - d;
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(max(0.0001, 1.0 - ndotv), 2.2);

        // Seamless spherical-like projection for crisp crystalline hex facets
        vec3 dir = normalize(vLocalPos + vec3(0.0001));
        vec2 hexUv = vec2(atan(dir.z, dir.x) * 2.2, dir.y * 4.2);
        float hd = hexEdgeDist(hexUv);
        float hexLine = 1.0 - smoothstep(0.02, 0.085, hd);

        // Animated upward scanning rune shimmer + impact crack flicker
        float scanWave = 0.5 + 0.5 * sin(dir.y * 7.5 - uTime * 4.4);
        float pulse = 0.85 + 0.15 * sin(uTime * 6.0);
        float crackPulse = uCrack * (0.5 + 0.5 * sin(uTime * 22.0 + dir.x * 9.0));

        float rimGlow = fresnel * (1.28 + 0.35 * scanWave) * pulse;
        float interior = 0.05 + hexLine * (0.34 + 0.25 * scanWave + crackPulse * 0.5);
        float intensity = rimGlow + interior;

        vec3 coreTint = mix(uColor, vec3(1.0, 1.0, 1.0), clamp(fresnel * 0.65 + hexLine * 0.35, 0.0, 0.92));
        vec3 col = coreTint * (0.9 + fresnel * 0.72 + crackPulse * 0.5);
        float alpha = clamp(intensity * uOpacity, 0.0, 0.96);

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 3. Single-Drawcall 600-Minion HD-2D Illustrated Billboard Sprite Shader:
 * Camera-facing bottom-anchored quads with per-instance:
 * - aUvOffset (vec2): selects 2x2 quadrant of minions_atlas.png
 * - aTint (vec3): per-archetype / burning / poisoned color tint
 * - aFlash (float): >0 = pure white HDR hit flash, <0 = icy crystalline freeze tint
 * - aSquash (vec2): (widthScale, heightScale) for bounce, squash & dead-slot culling
 * instanceMatrix carries world feet position in column 3 and 2D roll/wobble (cos, sin) in columns 0..1.
 */
export function createMinionSpriteInstancedMaterial(atlasTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTex },
    },
    vertexShader: `
      attribute vec2 aUvOffset;
      attribute vec3 aTint;
      attribute float aFlash;
      attribute vec2 aSquash;

      varying vec2 vUv;
      varying vec3 vTint;
      varying float vFlash;

      void main() {
        // Slight inner inset prevents mipmap bleeding across 2x2 atlas boundaries
        vUv = aUvOffset + vec2(0.004) + uv * 0.492;
        vTint = aTint;
        vFlash = aFlash;

        // Dead slots pass aSquash = (0, 0) -> collapse offscreen
        if (aSquash.x <= 0.001 || aSquash.y <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec3 worldCenter = instanceMatrix[3].xyz;
        float c = instanceMatrix[0][0];
        float s = instanceMatrix[0][1];

        vec2 scaled = vec2(position.x * aSquash.x, position.y * aSquash.y);
        vec2 rotated = vec2(
          scaled.x * c - scaled.y * s,
          scaled.x * s + scaled.y * c
        );

        // Extract camera billboard right & up basis vectors from viewMatrix
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 worldPos = worldCenter + camRight * rotated.x + camUp * rotated.y;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;

      varying vec2 vUv;
      varying vec3 vTint;
      varying float vFlash;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.28) discard;

        // Subtle miniature diorama brightness balance (keeps normal demons crisp below bloom threshold)
        vec3 rgb = tex.rgb * vTint * 0.94;

        if (vFlash > 0.01) {
          // Pure bright white HDR hit-flash pop
          rgb = mix(rgb, vec3(1.22, 1.22, 1.22), clamp(vFlash, 0.0, 1.0));
        } else if (vFlash < -0.01) {
          // Icy crystalline freeze tint
          float f = clamp(-vFlash, 0.0, 1.0);
          float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
          vec3 iceCol = vec3(0.32, 0.85, 1.15) * (0.55 + lum * 0.75);
          rgb = mix(rgb, iceCol, f * 0.78);
        }

        gl_FragColor = vec4(rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}

/**
 * 4. Animated 4x4 Flipbook Explosion / Impact Shader:
 * Smoothly crossfades across 16 hand-crafted radial ink-flame frames with HDR additive glow.
 */
export function createFlipbookMaterial(flipbookTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: flipbookTex },
      uFrame: { value: 0.0 },
      uColor: { value: new THREE.Color(0xffffff) },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uFrame;
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;

      vec2 calcFrameUv(vec2 uv, float frameIdx) {
        float idx = clamp(frameIdx, 0.0, 15.0);
        float col = mod(idx, 4.0);
        float row = floor(idx / 4.0);
        // FlipY=true -> row 0 is top (v in 0.75..1.0), row 3 is bottom (v in 0.0..0.25)
        float vOffset = (3.0 - row) * 0.25;
        return vec2(col * 0.25 + 0.002 + uv.x * 0.246, vOffset + 0.002 + uv.y * 0.246);
      }

      void main() {
        float f0 = floor(uFrame);
        float f1 = min(15.0, f0 + 1.0);
        float blend = fract(uFrame);

        vec4 s0 = texture2D(uMap, calcFrameUv(vUv, f0));
        vec4 s1 = texture2D(uMap, calcFrameUv(vUv, f1));
        vec4 tex = mix(s0, s1, blend);

        float alpha = tex.a * uOpacity;
        if (alpha < 0.015) discard;

        // HDR glow boost so peak explosion frames trigger selective UnrealBloom cleanly
        vec3 col = tex.rgb * uColor * 1.18;
        gl_FragColor = vec4(col, alpha * 0.86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}


/**
 * 5. Feathered Flowing Energy Ribbon Shader (Sword Qi & Ice Dragon Mist Trails):
 * Cross-width incandescent white-hot core -> saturated elemental glow -> zero-edge feathering,
 * smooth along-tail dissolve + flowing qi shimmer ripples (eliminates hard-edged polygonal strips!).
 */
export function createEnergyRibbonShaderMaterial(mode: 'sword' | 'lightning' = 'sword'): THREE.ShaderMaterial {
  const pack = getVfxPbrTexturePack();
  const isLightning = mode === 'lightning';
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: isLightning ? 0.96 : 0.92 },
      uMap: { value: isLightning ? pack.lightningArc : pack.ribbonPacked },
      uIsLightning: { value: isLightning ? 1.0 : 0.0 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aAlpha;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vUv = uv;
        vColor = aColor;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform sampler2D uMap;
      uniform float uIsLightning;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.005) discard;

        // Cross-width coordinate: 0 at ribbon spine -> 1 at outer feathered edges
        float dist = abs(vUv.y - 0.5) * 2.0;
        float fineCore = exp(-dist * dist * 18.0);

        if (uIsLightning > 0.5) {
          // Hand-painted crackling fractal heavenly thunder bolt (dual scrolling jagged arc + crisp plasma spine!)
          float flickerStep = floor(uTime * 18.0);
          float uScrollA = fract(vUv.x * 2.4 - uTime * 3.4 + flickerStep * 0.37);
          float uScrollB = fract(vUv.x * 3.1 + uTime * 2.6 + flickerStep * 0.61);
          vec4 arcA = texture2D(uMap, vec2(uScrollA, vUv.y));
          vec4 arcB = texture2D(uMap, vec2(uScrollB, 1.0 - vUv.y));
          float bolt = max(arcA.r, arcB.r * 0.62);
          float vFeather = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          float shape = clamp(bolt * 1.18 + fineCore * 0.32, 0.0, 1.0) * vFeather;
          float alpha = shape * vAlpha * uOpacity;
          if (alpha <= 0.015) discard;

          vec3 hotCore = vec3(1.25, 1.24, 1.32);
          float hotMask = pow(max(0.0001, bolt), 1.65);
          vec3 col = mix(vColor * 1.12, hotCore, clamp(hotMask * 0.82 + fineCore * 0.25, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        // Sword-Qi / Spirit Trail: samples AI-painted calligraphy flying-white ribbon (u=1 at sword hilt -> u=0 frayed tail)
        float uBrush = clamp(1.0 - vUv.x, 0.0, 1.0);
        vec4 brush = texture2D(uMap, vec2(uBrush, vUv.y));
        float edgeFeather = pow(max(0.0001, clamp(1.0 - dist, 0.0, 1.0)), 1.45);
        float headJoin = smoothstep(0.0, 0.05, vUv.x);
        float tailFade = pow(max(0.0001, clamp(1.0 - vUv.x, 0.0, 1.0)), 1.15);
        float ripple = 0.86 + 0.14 * sin(vUv.x * 16.0 - uTime * 14.0 + dist * 2.4);

        // Blend hand-painted dry-brush strands with guaranteed razor spine core so fast swords never blink out!
        float paintedMask = clamp(brush.r * 0.88 + fineCore * 0.42 * tailFade + brush.b * 0.24, 0.0, 1.0);
        float alpha = paintedMask * edgeFeather * headJoin * tailFade * ripple * vAlpha * uOpacity;
        if (alpha <= 0.012) discard;

        vec3 hotCore = vec3(1.2, 1.18, 1.1);
        float coreWeight = clamp((brush.g * 0.72 + fineCore * 0.62) * tailFade, 0.0, 1.0);
        vec3 col = mix(vColor * 1.08, hotCore, coreWeight);

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

/**
 * 6. Flowing Water-Caustic & Glacial Fresnel Crystal Shader:
 * Deep-to-shallow ocean-ice crystal shading + animated caustic shimmer + razor ice-white Fresnel rim!
 * Powers the 12-segment Ice Dragon body, crystalline fins, and Glacial Eruption ice spires.
 */
export function createWaterCrystalShaderMaterial(
  primaryHex: number,
  secondaryHex: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.92 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uOpacity;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(max(0.0001, 1.0 - ndotv), 2.0);

        // Directional top-left sunlit facet highlight
        vec3 lightDir = normalize(vec3(-0.45, 0.82, 0.36));
        float ndotl = clamp(dot(N, lightDir) * 0.5 + 0.5, 0.0, 1.0);

        // Flowing water caustic interference lines gliding across segments
        vec2 cp = vWorldPos.xz * 1.35 + vec2(-uTime * 3.2, vWorldPos.y * 0.9);
        float w1 = sin(cp.x * 2.1 + sin(cp.y * 1.7 + uTime * 2.4));
        float w2 = cos(cp.y * 2.4 - cos(cp.x * 1.9 - uTime * 2.8));
        float caustic = pow(clamp(0.5 + 0.5 * w1 * w2, 0.0, 1.0), 3.2);

        // Deep glacial blue -> crystalline cyan -> sparkling caustic -> razor icy-white Fresnel rim (high contrast!)
        vec3 deepIce = mix(uSecondary * 0.22, vec3(0.02, 0.14, 0.34), 0.58);
        vec3 bodyCol = mix(deepIce, uPrimary * 0.92, 0.18 + pow(ndotl, 1.35) * 0.74);
        bodyCol += vec3(0.32, 0.78, 0.96) * caustic * 0.42;
        float tightRim = pow(max(0.0001, 1.0 - ndotv), 2.35);
        vec3 rimCol = vec3(0.95, 1.15, 1.26);
        vec3 col = mix(bodyCol, rimCol, clamp(tightRim * 0.84, 0.0, 0.86));

        float alpha = clamp((0.82 + tightRim * 0.16 + caustic * 0.08) * uOpacity, 0.0, 0.98);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}

/**
 * 7. Rolling 3D Tsunami Wave Shader (极寒冰潮):
 * Animated surging water texture + churning frothy frost-white wave crest + soft translucent base!
 */
export function createTidalWaveShaderMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.76 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 p = position;
        // Organic churning ripple strongest along the curling crest (uv.y -> 1)
        float crestWave = sin(uv.x * 14.0 + uTime * 7.5) * 0.15 + cos(uv.x * 23.0 - uTime * 5.2) * 0.08;
        p += normal * crestWave * smoothstep(0.25, 1.0, uv.y);

        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Scrolling surging wave striations & breaking white-frost seafoam
        vec2 flowA = vec2(vUv.x * 6.5, vUv.y * 4.5 - uTime * 3.4);
        vec2 flowB = vec2(vUv.x * 12.0 + uTime * 1.4, vUv.y * 8.0 - uTime * 5.2);
        float n = vnoise(flowA) * 0.62 + vnoise(flowB) * 0.38;

        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float fresnel = pow(max(0.0001, 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0)), 1.9);

        // Side & bottom feathering so the tidal wall blends cleanly with the stone bridge (NormalBlending, zero whiteout!)
        float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float baseFade = smoothstep(0.0, 0.18, vUv.y);
        // Keep sharp frost-white seafoam ONLY along the curling leading crest (vUv.y > 0.80)
        float crestFoam = smoothstep(0.79, 0.94, vUv.y + (n - 0.5) * 0.14);
        float cyanStreak = smoothstep(0.66, 0.90, n) * smoothstep(0.15, 0.78, vUv.y) * 0.42;

        vec3 deepWater = mix(uColor * 0.24, vec3(0.02, 0.16, 0.38), 0.62);
        vec3 midWater = mix(deepWater, uColor * 0.88, smoothstep(0.08, 0.76, vUv.y) * 0.78 + n * 0.18);
        midWater += vec3(0.12, 0.45, 0.68) * cyanStreak;
        vec3 foamWhite = vec3(0.96, 1.04, 1.12);
        vec3 col = mix(midWater, foamWhite, clamp(crestFoam * 0.92 + fresnel * 0.16, 0.0, 0.94));

        float alpha = sideFade * baseFade * (0.66 + crestFoam * 0.3 + fresnel * 0.1) * uOpacity;
        if (alpha <= 0.02) discard;

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 8. Organic Glacial Ice & Frost Crack Ground Shader:
 * Driven by createFrostIceTexture() with crystalline diamond micro-glints & organic melt dissolve.
 * Uses NormalBlending so overlapping Frost River tiles seamlessly merge without additive whiteout!
 */
export function createFrostGroundShaderMaterial(frostTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: frostTex },
      uTime: { value: 0 },
      uLifeRemain: { value: 1.0 },
      uColor: { value: new THREE.Color(0x67e8f9) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uLifeRemain;
      uniform vec3 uColor;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a <= 0.02) discard;

        // Organic melting dissolve: soft outer frost recedes first, crystalline crack veins linger longest
        float meltEdge = (1.0 - clamp(uLifeRemain, 0.0, 1.0)) * 0.72;
        float dissolvedAlpha = smoothstep(meltEdge, meltEdge + 0.26, tex.a) * tex.a;
        float lifeFade = smoothstep(0.0, 0.25, uLifeRemain);
        float alpha = dissolvedAlpha * lifeFade * 0.78;
        if (alpha <= 0.015) discard;

        // Subtle sparkling ice crystal micro-glints across the frozen veins
        vec2 glintCell = floor(vWorldPos.xz * 4.5);
        float glintRnd = hash21(glintCell);
        float sparkle = pow(0.5 + 0.5 * sin(uTime * 5.5 + glintRnd * 42.0), 10.0) * step(0.78, glintRnd);

        vec3 baseIce = mix(vec3(0.22, 0.62, 0.88), vec3(0.92, 0.98, 1.02), tex.r * 0.62);
        vec3 col = baseIce * tex.rgb + vec3(0.88, 1.04, 1.12) * sparkle * tex.a * 0.7;

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 9. Single-DrawCall 288-Cell GPU Elemental Field Ground Shader (五行灵脉场):
 * Bilinearly interpolates the 24x12 RGBA DataTexture (R=fire, G=ice, B=thunder, A=max(poison*0.7, flash))
 * directly in world space x in [-18,30], z in [-12,12], fusing tiled crystalline frost cracks,
 * molten fire ember veins, crackling conductive thunder arcs, venom mist, and detonation flashes!
 */
let sharedEmptyFieldTexB: THREE.DataTexture | null = null;
function getFallbackFieldTexB(): THREE.DataTexture {
  if (!sharedEmptyFieldTexB) {
    sharedEmptyFieldTexB = new THREE.DataTexture(
      new Uint8Array([0, 0, 0, 0]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    sharedEmptyFieldTexB.needsUpdate = true;
  }
  return sharedEmptyFieldTexB;
}

export function createElementalFieldGroundShaderMaterial(
  fieldTex: THREE.DataTexture,
  frostTex: THREE.Texture,
  fieldTexB?: THREE.DataTexture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFieldMap: { value: fieldTex },
      uFieldMapB: { value: fieldTexB ?? getFallbackFieldTexB() },
      uFrostMap: { value: frostTex },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uFieldMap;
      uniform sampler2D uFieldMapB;
      uniform sampler2D uFrostMap;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 fieldUv = vUv;
        if (fieldUv.x < 0.0 || fieldUv.x > 1.0 || fieldUv.y < 0.0 || fieldUv.y > 1.0) discard;

        vec4 field = texture2D(uFieldMap, fieldUv);
        vec4 fieldB = texture2D(uFieldMapB, fieldUv);
        float fire = field.r;
        float ice = field.g;
        float thunder = field.b;
        float aux = field.a;
        float metal = fieldB.r;
        float earth = fieldB.g;
        float voidF = fieldB.b;
        float sheng = fieldB.a;

        float peakA = max(max(fire, ice), max(thunder, aux));
        float peakB = max(max(metal, earth), max(voidF, sheng));
        if (max(peakA, peakB) < 0.03) discard;

        // Soft arena border vignette so painted field cells fade cleanly at bridge edges
        float edgeMask =
          smoothstep(0.0, 0.035, fieldUv.x) *
          smoothstep(1.0, 0.965, fieldUv.x) *
          smoothstep(0.0, 0.055, fieldUv.y) *
          smoothstep(1.0, 0.945, fieldUv.y);

        // Multi-scale tiled glacial crack sampling via hardware RepeatWrapping (zero fract() mip-seam artifacts!)
        vec2 fUvA = vWorldPos.xz * 0.145;
        vec2 fUvB = vec2(vWorldPos.x * 0.11 + vWorldPos.z * 0.09, vWorldPos.z * 0.12 - vWorldPos.x * 0.08);
        vec4 frostA = texture2D(uFrostMap, fUvA);
        vec4 frostB = texture2D(uFrostMap, fUvB);
        float crackTex = clamp(max(frostA.a * 0.95, frostB.a * 0.65), 0.0, 1.0);
        float crackVeins = smoothstep(0.32, 0.78, max(frostA.r, frostB.r));

        // 1. Translucent Glacial Ice River (lets carved bridge stones show crisply beneath!)
        float iceMask = smoothstep(0.05, 0.42, ice);
        vec2 glintCell = floor(vWorldPos.xz * 4.2);
        float glintRnd = hash21(glintCell);
        float sparkle = pow(0.5 + 0.5 * sin(uTime * 5.2 + glintRnd * 40.0), 10.0) * step(0.78, glintRnd);
        vec3 iceCol = mix(vec3(0.16, 0.58, 0.86), vec3(0.92, 0.98, 1.04), crackVeins * 0.72) + vec3(0.85, 1.0, 1.1) * sparkle * 0.6;
        float iceAlpha = iceMask * (0.20 + crackTex * 0.34 + crackVeins * 0.22);

        // 2. Scorched Molten Fire Domain (flowing magma fissures & glowing cinder ripples)
        float fireMask = smoothstep(0.06, 0.45, fire);
        float fNoise = vnoise(vWorldPos.xz * 0.75 + vec2(-uTime * 1.3, uTime * 0.9));
        float fVein = smoothstep(0.42, 0.86, fNoise + crackVeins * 0.32);
        vec3 fireCol = mix(vec3(0.76, 0.16, 0.04), vec3(1.18, 0.68, 0.18), fVein);
        float fireAlpha = fireMask * (0.24 + fVein * 0.44);

        // 3. Conductive Thunder Arcs (crackling electric blue-violet veins surging across ice/ground!)
        float thunderMask = smoothstep(0.06, 0.42, thunder);
        float arcWave = sin(vWorldPos.x * 2.8 + uTime * 16.0 + vnoise(vWorldPos.xz * 1.4) * 5.5);
        float arcLine = pow(clamp(1.0 - abs(arcWave), 0.0, 1.0), 4.0);
        float tPulse = 0.72 + 0.28 * sin(uTime * 22.0 + vWorldPos.z * 2.0);
        vec3 thunderCol = mix(vec3(0.48, 0.28, 1.05), vec3(0.95, 1.16, 1.28), clamp(arcLine + crackVeins * 0.45, 0.0, 1.0));
        float thunderAlpha = thunderMask * (0.20 + arcLine * 0.48 + crackVeins * 0.18) * tPulse;

        // 4. Poison Miasma (aux <= 0.72) + High-Energy Reaction Detonation Flash (aux > 0.72)
        float poisonMask = smoothstep(0.08, 0.55, aux) * (1.0 - smoothstep(0.72, 0.88, aux));
        float pNoise = vnoise(vWorldPos.xz * 0.65 - vec2(uTime * 0.7, -uTime * 0.5));
        vec3 poisonCol = mix(vec3(0.08, 0.46, 0.22), vec3(0.45, 0.96, 0.42), pNoise);
        float poisonAlpha = poisonMask * (0.18 + pNoise * 0.28);

        float flashMask = smoothstep(0.72, 0.98, aux);
        vec3 flashCol = mix(vec3(0.92, 1.08, 1.18), vec3(1.18, 1.02, 0.65), fireMask);
        float flashAlpha = flashMask * 0.46;

        // 5. Layer B · Metal Sword-Intent Geometric Array (金 · 青金剑意阵纹)
        float metalMask = smoothstep(0.06, 0.44, metal);
        vec2 mGrid = abs(fract(vWorldPos.xz * 0.36 + vec2(uTime * 0.08, -uTime * 0.06)) - 0.5);
        float mLine = smoothstep(0.42, 0.48, max(mGrid.x, mGrid.y));
        vec3 metalCol = mix(vec3(0.24, 0.58, 0.56), vec3(0.98, 0.88, 0.44), clamp(mLine * 0.85 + crackVeins * 0.25, 0.0, 1.0));
        float metalAlpha = metalMask * (0.18 + mLine * 0.34);

        // 6. Layer B · Earth Tectonic Fissures (土 · 暖赭岩裂)
        float earthMask = smoothstep(0.06, 0.44, earth);
        float eNoise = vnoise(vWorldPos.xz * 0.95);
        float eCrack = smoothstep(0.46, 0.82, crackVeins * 0.65 + eNoise * 0.5);
        vec3 earthCol = mix(vec3(0.38, 0.22, 0.10), vec3(0.95, 0.66, 0.24), eCrack);
        float earthAlpha = earthMask * (0.22 + eCrack * 0.36);

        // 7. Layer B · Void Starlight Rift (虚 · 归墟星渊)
        float voidMask = smoothstep(0.06, 0.44, voidF);
        float vSwirl = vnoise(vWorldPos.xz * 0.85 + vec2(sin(uTime * 1.4), cos(uTime * 1.1)) * 0.6);
        float vStar = step(0.84, hash21(floor(vWorldPos.xz * 3.8 + floor(uTime * 2.0) * 0.1)));
        vec3 voidCol = mix(vec3(0.14, 0.08, 0.32), vec3(0.68, 0.44, 0.98), vSwirl) + vec3(0.92, 0.88, 1.05) * vStar * 0.45;
        float voidAlpha = voidMask * (0.24 + vSwirl * 0.34);

        // 8. Layer B · Five-Element Generating Ripple (五行相生翠金涟漪)
        float shengMask = smoothstep(0.06, 0.45, sheng);
        float sRing = 0.5 + 0.5 * sin(length(vWorldPos.xz) * 2.4 - uTime * 9.0);
        vec3 shengCol = mix(vec3(0.18, 0.78, 0.58), vec3(1.06, 0.94, 0.54), sRing);
        float shengAlpha = shengMask * (0.22 + sRing * 0.30);

        // Clean weighted NormalBlending composite (never whiteouts even when all 7 layers overlap!)
        float totalW =
          iceAlpha + fireAlpha + thunderAlpha + poisonAlpha + flashAlpha +
          metalAlpha + earthAlpha + voidAlpha + shengAlpha + 0.0001;
        vec3 col =
          (iceCol * iceAlpha +
            fireCol * fireAlpha +
            thunderCol * thunderAlpha +
            poisonCol * poisonAlpha +
            flashCol * flashAlpha +
            metalCol * metalAlpha +
            earthCol * earthAlpha +
            voidCol * voidAlpha +
            shengCol * shengAlpha) / totalW;

        // P1-4 Muted Readability Ceiling: clamp ground field luminance & alpha so Wave 4-5 overlap never hides mobs or Boss telegraphs!
        col = min(col, vec3(0.86));
        float maxA = max(max(iceAlpha, fireAlpha), max(thunderAlpha, max(poisonAlpha, flashAlpha)));
        float maxB = max(max(metalAlpha, earthAlpha), max(voidAlpha, shengAlpha));
        float alpha = clamp(max(maxA, maxB) + 0.10 * min(iceAlpha, thunderAlpha) + 0.08 * shengAlpha, 0.0, 0.56) * edgeMask;
        if (alpha < 0.015) discard;

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 10. Zero-GC Single-DrawCall Instanced Shockwave Shader:
 * Renders up to 16 simultaneous feathered dual-ring shockwaves with transparent interiors
 * and zero runtime RingGeometry allocation or disposal!
 */
export function createInstancedShockwaveShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec3 aColor;
      attribute float aProgress;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vProgress;

      void main() {
        vUv = uv;
        vColor = aColor;
        vProgress = aProgress;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vProgress;

      void main() {
        if (vProgress <= 0.001 || vProgress >= 0.999) discard;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.46) discard;

        // Feathered outer elemental wave + razor bright leading rim, clean hollow center
        float outerBand = smoothstep(0.50, 0.86, r) * smoothstep(1.0, 0.90, r);
        float coreRim = exp(-pow((r - 0.90) * 24.0, 2.0));
        float fade = pow(1.0 - vProgress, 1.35);

        float alpha = clamp((outerBand * 0.72 + coreRim * 0.52) * fade, 0.0, 0.88);
        if (alpha < 0.015) discard;

        vec3 col = mix(vColor * 1.02, vec3(1.12, 1.15, 1.20), coreRim * 0.72);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 11. Relativistic Logarithmic-Spiral Black Hole Accretion Disk Shader (虚空黑洞 / 星炎超新星):
 * Renders a razor-sharp inner photon ring, swirling spiral plasma arms, and smooth outer starlight
 * dissolve. Smoothly morphs from Void Violet (uEmpower=0) to Solar Supernova Flame (uEmpower=1)!
 */
export function createBlackHoleAccretionShaderMaterial(
  primaryHex = 0x818cf8,
  secondaryHex = 0xc084fc
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uEmpower: { value: 0.0 },
      uOpacity: { value: 0.94 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uEmpower;
      uniform float uOpacity;

      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.25) discard;

        float angle = atan(p.y, p.x);
        // Logarithmic spiral coordinates accelerating inward toward event horizon
        float spin = uTime * (2.6 + uEmpower * 1.4);
        float spiralA = angle * 3.0 + log(r + 0.06) * 8.5 - spin;
        float spiralB = angle * 5.0 + log(r + 0.08) * 12.0 - spin * 1.35;

        // Seamless 2D periodic trig swirl (eliminates atan branch cut seam along -X!)
        vec2 pNorm = p / max(r, 0.001);
        float c2 = pNorm.x * pNorm.x - pNorm.y * pNorm.y;
        float s2 = 2.0 * pNorm.x * pNorm.y;
        float nA = vnoise(vec2(c2 * 1.4 + s2 * 1.4 + r * 2.5, r * 6.0 - uTime * 2.2));
        float nB = vnoise(vec2(pNorm.x * 2.1 - pNorm.y * 2.1, r * 9.0 - uTime * 3.0));
        float armA = 0.5 + 0.5 * sin(spiralA + nA * 2.4);
        float armB = 0.5 + 0.5 * sin(spiralB - nB * 2.0);
        float arms = pow(armA * 0.62 + armB * 0.38, 1.55);

        // Razor bright Einstein photon ring hugging r ~ 0.30 (leaves event horizon pitch black!)
        float photonRing = exp(-pow((r - 0.30) * 22.0, 2.0));
        float innerCut = smoothstep(0.25, 0.295, r);
        float outerFade = smoothstep(1.0, 0.44, r);
        float midBand = smoothstep(0.28, 0.40, r) * smoothstep(0.98, 0.48, r);

        vec3 voidInner = mix(uSecondary, vec3(0.84, 0.78, 1.08), 0.48);
        vec3 voidOuter = mix(uPrimary * 0.52, uSecondary * 0.90, arms);
        vec3 fireInner = vec3(1.06, 0.74, 0.34);
        vec3 fireOuter = mix(vec3(0.76, 0.14, 0.03), vec3(1.02, 0.44, 0.10), arms);

        vec3 innerCol = mix(voidInner, fireInner, uEmpower);
        vec3 outerCol = mix(voidOuter, fireOuter, uEmpower);

        vec3 col = mix(outerCol, innerCol, clamp(photonRing * 0.88 + smoothstep(0.56, 0.30, r) * 0.45, 0.0, 1.0));
        col += vec3(0.98, 0.94, 1.06) * photonRing * 0.32;

        float alpha = innerCut * clamp(photonRing * 0.9 + midBand * (0.24 + arms * 0.58) * outerFade, 0.0, 0.88) * uOpacity;
        if (alpha < 0.015) discard;

        gl_FragColor = vec4(col, alpha * 0.76);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 12. Crimson Lotus Fire Petal Shader (太古炎炉 / 红莲业火阵):
 * Organic lotus-petal vein striations, flickering fiery tips, incandescent gold inner heart,
 * and dynamic implosion glow (uCollapse) for the Lv.5 Crimson Lotus Finale!
 */
export function createLotusFlameShaderMaterial(
  primaryHex = 0xff4518,
  secondaryHex = 0xfde047
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uCollapse: { value: 0.0 },
      uOpacity: { value: 0.88 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uCollapse;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 p = position;
        // Gentle breathing flame flicker strongest near lotus petal tip (uv.y -> 1)
        float flutter = sin(uTime * 7.5 + p.x * 3.5 + p.y * 2.2) * 0.09 * smoothstep(0.25, 1.0, uv.y);
        p += normal * flutter;
        // Pull tip slightly inward as collapse approaches
        p.z -= uCollapse * 0.42 * uv.y * uv.y;

        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uCollapse;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // Pointed lotus petal silhouette mask
        float cx = abs(vUv.x - 0.5) * 2.0;
        float widthAtY = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159) * (1.0 - 0.22 * vUv.y);
        float petalMask = 1.0 - smoothstep(max(0.02, widthAtY - 0.12), widthAtY + 0.02, cx);
        if (petalMask < 0.02) discard;

        // Fiery lotus veins radiating upward
        float vein = pow(0.5 + 0.5 * cos(cx * 14.0 - vUv.y * 5.0 + uTime * 3.2), 3.0);
        float rim = smoothstep(max(0.0, widthAtY - 0.22), widthAtY, cx);
        float riseWave = 0.78 + 0.22 * sin(vUv.y * 12.0 - uTime * 8.5);

        vec3 baseCrimson = uPrimary * 0.45;
        vec3 midLotus = mix(baseCrimson, uPrimary * 1.15, smoothstep(0.06, 0.55, vUv.y));
        vec3 tipGold = mix(midLotus, uSecondary * 1.24, smoothstep(0.52, 0.96, vUv.y) + rim * 0.45 + uCollapse * 0.4);
        vec3 col = tipGold + vec3(0.32, 0.14, 0.04) * vein * riseWave;

        float alpha = petalMask * (0.58 + rim * 0.34 + vein * 0.14) * smoothstep(0.0, 0.12, vUv.y) * uOpacity;
        if (alpha < 0.02) discard;

        gl_FragColor = vec4(col, alpha * 0.82);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 13. Volumetric Heavenly Thunder Pillar Shader (九霄天雷柱 / 太虚紫霄劫):
 * Descending helical high-voltage plasma streaks, blazing white-violet axial core,
 * Fresnel silhouette softening, and rapid thunder-surge strobing.
 */
export function createThunderPillarShaderMaterial(
  primaryHex = 0xc084fc,
  coreHex = 0xe0f2fe
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uCore: { value: new THREE.Color(coreHex) },
      uOpacity: { value: 0.92 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uCore;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float centerMask = pow(abs(dot(N, V)), 0.72);

        // High-speed downward cascading helical lightning ribbons
        float jitter = vnoise(vec2(vUv.y * 8.0 + uTime * 18.0, vUv.x * 6.0));
        float helixA = sin(vUv.x * 18.8495 + vUv.y * 10.0 + uTime * 22.0 + jitter * 3.6);
        float helixB = sin(vUv.x * 31.4159 - vUv.y * 14.0 + uTime * 28.0 - jitter * 2.8);
        float arcA = pow(clamp(1.0 - abs(helixA), 0.0, 1.0), 4.2);
        float arcB = pow(clamp(1.0 - abs(helixB), 0.0, 1.0), 5.0);
        float plasma = clamp(arcA * 0.85 + arcB * 0.65, 0.0, 1.0);

        float vertFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float flicker = 0.82 + 0.18 * sin(uTime * 46.0 + vUv.y * 6.0);

        vec3 col = mix(uPrimary * 1.08, uCore * 1.24, clamp(plasma * 0.78 + pow(centerMask, 2.2) * 0.52, 0.0, 1.0));
        float alpha = (centerMask * 0.42 + plasma * 0.78) * vertFade * flicker * uOpacity;
        if (alpha < 0.02) discard;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 14. Molten Fissure Meteor / Xuan-Tian Boulder Shader (五指镇压 / 天降陨星):
 * Cracked dark obsidian-basalt crust with animated pulsing molten magma veins and incandescent Fresnel heat rim!
 */
export function createMagmaRockShaderMaterial(
  crustHex = 0x2a1814,
  magmaHex = 0xff6b26
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCrust: { value: new THREE.Color(crustHex) },
      uMagma: { value: new THREE.Color(magmaHex) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCrust;
      uniform vec3 uMagma;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
              mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
              mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(-0.4, 0.85, 0.35));
        float ndotl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        float fresnel = pow(max(0.0001, 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0)), 2.2);

        // Ridge noise produces crisp glowing tectonic magma fissures across the boulder
        float n1 = noise3(vLocalPos * 2.1 + vec3(0.0, uTime * 0.45, 0.0));
        float n2 = noise3(vLocalPos * 4.2 - vec3(uTime * 0.3, 0.0, uTime * 0.3));
        float ridge = 1.0 - abs(n1 * 2.0 - 1.0);
        float crack = smoothstep(0.66, 0.92, ridge + (n2 - 0.5) * 0.25);
        float pulse = 0.82 + 0.18 * sin(uTime * 8.0 + n1 * 6.0);

        vec3 basalt = uCrust * (0.45 + ndotl * 0.72);
        vec3 lava = mix(uMagma * 1.15, vec3(1.32, 1.12, 0.56), smoothstep(0.78, 0.96, ridge) * pulse);
        vec3 col = mix(basalt, lava, crack);
        col += uMagma * fresnel * 0.85;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * 15. Spinning Wind-Blade Chakram Motion-Blur Disc Shader (旋风剑轮 / 烈焰风火轮 / 玄冰霜轮):
 * Renders 3 razor curved motion-blur crescent streaks spinning around a hollow Taiji hub,
 * instantly distinguishing Boomerang Tempest Wheels from regular flying swords!
 */
export function createChakramDiscShaderMaterial(
  primaryHex = 0x38bdf8,
  secondaryHex = 0xfde047
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.9 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uOpacity;

      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.24) discard;

        float ang = atan(p.y, p.x);
        // 3 sweeping curved blade trails rotating rapidly
        float phase = clamp(mod(ang * 3.0 - uTime * 16.0 - r * 3.2, 6.2831853) / 6.2831853, 0.0, 1.0);
        float streak = smoothstep(0.0, 0.08, phase) * pow(max(0.0001, 1.0 - phase), 1.45);
        float outerEdge = exp(-pow((r - 0.86) * 18.0, 2.0));
        float band = smoothstep(0.28, 0.58, r) * smoothstep(1.0, 0.84, r);

        float intensity = band * (0.24 + streak * 0.92) + outerEdge * (0.35 + streak * 0.65);
        vec3 col = mix(uPrimary * 1.05, uSecondary * 1.2, clamp(outerEdge * 0.72 + streak * 0.45, 0.0, 1.0));
        col = mix(col, vec3(1.18, 1.2, 1.24), outerEdge * streak * 0.6);

        float alpha = clamp(intensity * uOpacity, 0.0, 0.92);
        if (alpha < 0.02) discard;

        gl_FragColor = vec4(col, alpha * 0.82);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// =============================================================================
// PHASE P0 ANTI-PRIMITIVE GUOCHAO XIANXIA SHADERS (#16 - #19)
// =============================================================================

/**
 * 16. Dark Ink / Soot / Abyssal Storm Underlay Shader (NormalBlending · 80% Dark Grounding):
 * Lays down deep pine-soot black / crow-cyan / volcanic smoke behind bright highlights so
 * foreground flames, lightning & frost pop with movie-grade contrast (zero Additive washout!).
 */
export function createInkSmokeUnderlayShaderMaterial(
  darkHex: number,
  edgeTintHex: number,
  mode: 'radial' | 'column' = 'radial'
): THREE.ShaderMaterial {
  const noiseTex = getVfxNoiseFlowTexture();
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNoiseTex: { value: noiseTex },
      uDarkColor: { value: new THREE.Color(darkHex) },
      uEdgeColor: { value: new THREE.Color(edgeTintHex) },
      uOpacity: { value: 0.82 },
      uDissolve: { value: 0.0 },
      uScrollSpeed: { value: 0.55 },
      uIsColumn: { value: mode === 'column' ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNoiseTex;
      uniform vec3 uDarkColor;
      uniform vec3 uEdgeColor;
      uniform float uOpacity;
      uniform float uDissolve;
      uniform float uScrollSpeed;
      uniform float uIsColumn;

      varying vec2 vUv;

      void main() {
        float mask = 1.0;
        vec2 flowUv;
        if (uIsColumn > 0.5) {
          // Soft feathered top & bottom erosion (zero hard horizontal cut!)
          float vFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float uEdge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          mask = vFade * (0.45 + 0.55 * uEdge);
          flowUv = vec2(vUv.x * 1.6 - uTime * uScrollSpeed * 0.45, vUv.y * 1.35 - uTime * uScrollSpeed);
        } else {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          // Seamless 2D Cartesian swirl rotation (eliminates polar atan branch cut & mipmap seam!)
          float swirlAng = r * 2.45 - uTime * uScrollSpeed * 1.15;
          float cs = cos(swirlAng);
          float sn = sin(swirlAng);
          vec2 rotP = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y);
          flowUv = rotP * 0.85 + 0.5 + vec2(0.0, -uTime * uScrollSpeed * 0.14);
          mask = smoothstep(1.0, 0.34, r);
        }

        vec4 n1 = texture2D(uNoiseTex, flowUv);
        vec4 n2 = texture2D(uNoiseTex, flowUv * 1.7 + vec2(n1.b * 0.18, -uTime * 0.18));
        float density = (n1.r * 0.62 + n2.a * 0.38) * mask;

        float cut = uDissolve * 0.92 + 0.14;
        float alpha = smoothstep(cut, cut + 0.28, density);
        if (alpha < 0.02) discard;

        // Subtle mineral glow strictly along eroded outer wisps; 80% stays deep ink
        float edgeBand = smoothstep(cut + 0.24, cut + 0.02, density) * smoothstep(cut - 0.03, cut + 0.06, density);
        vec3 col = mix(uDarkColor, uEdgeColor * 0.75, clamp(edgeBand * 0.78 + n2.g * 0.16, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 17. Painterly Erosion Ribbon Shader (水墨飞白 + 敦煌三段色 + 边缘熔蚀):
 * Replaces pure-math sin() strips with calligraphic brush-stroke silhouettes, Voronoi erosion,
 * and strict 80/15/5 value contrast (dark ink edge -> mineral body -> 5% incandescent spine).
 */
export function createPainterlyErosionRibbonMaterial(
  triad: DunhuangTriad,
  options?: {
    additive?: boolean;
    scrollSpeed?: number;
    opacity?: number;
    noiseScale?: number;
    coreBoost?: number;
  }
): THREE.ShaderMaterial {
  const brushTex = getVfxPbrTexturePack().ribbonPacked;
  const noiseTex = getVfxNoiseFlowTexture();
  const additive = options?.additive ?? false;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBrushTex: { value: brushTex },
      uNoiseTex: { value: noiseTex },
      uDarkColor: { value: new THREE.Color(triad.darkHex) },
      uMineralColor: { value: new THREE.Color(triad.mineralHex) },
      uHotColor: { value: new THREE.Color(triad.hotHex) },
      uOpacity: { value: options?.opacity ?? 0.92 },
      uDissolve: { value: 0.0 },
      uScrollSpeed: { value: options?.scrollSpeed ?? 1.45 },
      uNoiseScale: { value: options?.noiseScale ?? 1.6 },
      uCoreBoost: { value: options?.coreBoost ?? 1.28 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uBrushTex;
      uniform sampler2D uNoiseTex;
      uniform vec3 uDarkColor;
      uniform vec3 uMineralColor;
      uniform vec3 uHotColor;
      uniform float uOpacity;
      uniform float uDissolve;
      uniform float uScrollSpeed;
      uniform float uNoiseScale;
      uniform float uCoreBoost;

      varying vec2 vUv;

      void main() {
        // Sample turbulent noise flow for painterly distortion & edge erosion
        vec2 nUv = vec2(vUv.x * uNoiseScale - uTime * uScrollSpeed, vUv.y * 1.2 + uTime * 0.18);
        vec4 nSample = texture2D(uNoiseTex, nUv);
        vec2 warpedUv = vec2(
          clamp(vUv.x + (nSample.b - 0.5) * 0.09, 0.0, 1.0),
          clamp(vUv.y + (nSample.r - 0.5) * 0.16, 0.0, 1.0)
        );

        vec4 brush = texture2D(uBrushTex, warpedUv);
        // End-cap feather so ribbons never display hard start/end geometry cuts
        float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float shape = brush.r * endFade;
        float erosionField = shape * (0.58 + 0.42 * nSample.a) + brush.b * 0.16 * endFade;

        float cut = uDissolve * 0.9 + 0.12;
        float alpha = smoothstep(cut, cut + 0.18, erosionField);
        if (alpha < 0.025) discard;

        // 3-stop Dunhuang mineral ramp: dark outer ink -> saturated mineral mid -> 5% hot spine/edge
        float coreMask = smoothstep(0.42, 0.92, brush.g * (0.7 + 0.3 * nSample.g));
        float dissolveRim = smoothstep(cut + 0.15, cut + 0.01, erosionField) * smoothstep(cut - 0.02, cut + 0.05, erosionField);
        float hotMask = clamp(pow(coreMask, 2.2) * 0.88 + dissolveRim * uDissolve * 1.1, 0.0, 1.0);

        vec3 col = mix(uDarkColor, uMineralColor * 1.12, smoothstep(0.14, 0.62, erosionField));
        col = mix(col, uHotColor * uCoreBoost, hotMask);

        gl_FragColor = vec4(col, alpha * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 18. Sculpted Mineral & Bronze Artifact Shader (硬折面青铜/玄冰晶簇/玄铁实体材质):
 * Grounds the base in deep dark ink/patina while igniting strictly carved cloud-thunder grooves,
 * astronomical ticks, ice cracks, and sharp facet edges into selective mineral/incandescent light.
 * ornamentMode: 0 = bronze Yunlei fretwork (R), 1 = 28-mansion ticks (G), 2 = dark sculpted ice crystal
 */
export function createSculptedMineralArtifactMaterial(
  triad: DunhuangTriad,
  options?: {
    ornamentMode?: 0 | 1 | 2;
    grooveGlow?: number;
    fresnelPower?: number;
    uvRepeatX?: number;
    opacity?: number;
  }
): THREE.ShaderMaterial {
  const bronzeTex = getBronzeOrnamentStripTexture();
  const noiseTex = getVfxNoiseFlowTexture();

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBronzeTex: { value: bronzeTex },
      uNoiseTex: { value: noiseTex },
      uDarkColor: { value: new THREE.Color(triad.darkHex) },
      uMineralColor: { value: new THREE.Color(triad.mineralHex) },
      uHotColor: { value: new THREE.Color(triad.hotHex) },
      uAccentColor: { value: new THREE.Color(triad.accentHex) },
      uOrnamentMode: { value: options?.ornamentMode ?? 0 },
      uGrooveGlow: { value: options?.grooveGlow ?? 1.05 },
      uFresnelPower: { value: options?.fresnelPower ?? 2.8 },
      uUvRepeatX: { value: options?.uvRepeatX ?? 2.0 },
      uOpacity: { value: options?.opacity ?? 1.0 },
      uDissolve: { value: 0.0 },
      uPulse: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewPos;
      varying float vLocalY;
      void main() {
        vUv = uv;
        vLocalY = uv.y;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vViewPos = cameraPosition - worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uBronzeTex;
      uniform sampler2D uNoiseTex;
      uniform vec3 uDarkColor;
      uniform vec3 uMineralColor;
      uniform vec3 uHotColor;
      uniform vec3 uAccentColor;
      uniform float uOrnamentMode;
      uniform float uGrooveGlow;
      uniform float uFresnelPower;
      uniform float uUvRepeatX;
      uniform float uOpacity;
      uniform float uDissolve;
      uniform float uPulse;

      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewPos;
      varying float vLocalY;

      void main() {
        vec4 nTex = texture2D(uNoiseTex, vUv * vec2(1.8, 1.8) + vec2(0.0, -uTime * 0.08));
        if (uDissolve > 0.005) {
          float cut = uDissolve * 1.05;
          if (nTex.a < cut) discard;
        }

        // Key + rim directional light for crisp chiseled 3D facets
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewPos);
        vec3 L = normalize(vec3(0.45, 0.82, 0.35));
        float ndl = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
        float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), uFresnelPower);

        // Dark ground-contact gradient: base stays dark rooted into stone, upper tips catch light
        float heightGrad = smoothstep(0.04, 0.88, vLocalY);
        vec3 baseCol = mix(uDarkColor * 0.85, mix(uDarkColor, uMineralColor, 0.48) * (0.65 + 0.55 * ndl), heightGrad);

        float groove = 0.0;
        if (uOrnamentMode < 0.5) {
          // Mode 0: Bronze Yunlei carved cloud-thunder fretwork
          vec2 bUv = vec2(vUv.x * uUvRepeatX, clamp(vUv.y, 0.02, 0.98));
          groove = texture2D(uBronzeTex, bUv).r;
          baseCol = mix(baseCol, uMineralColor * 0.72, (0.3 + 0.5 * ndl) * 0.45);
          float glowWave = 0.72 + 0.28 * sin(uTime * 4.5 + vUv.x * 12.0) + uPulse * 0.8;
          baseCol += mix(uAccentColor, uHotColor, 0.55) * groove * uGrooveGlow * glowWave * (0.4 + 0.6 * heightGrad);
        } else if (uOrnamentMode < 1.5) {
          // Mode 1: 28-Mansion astronomical bronze ticks & patina
          vec2 bUv = vec2(vUv.x * uUvRepeatX, clamp(vUv.y, 0.02, 0.98));
          groove = texture2D(uBronzeTex, bUv).g;
          baseCol = mix(baseCol, uAccentColor * 0.48, 0.28 * ndl);
          baseCol += mix(uAccentColor, uHotColor, 0.68) * smoothstep(0.35, 0.82, groove) * uGrooveGlow * (0.85 + 0.25 * sin(uTime * 5.0));
        } else {
          // Mode 2: Sculpted Dark-Rooted Xianxia Ice Crystal Cluster (zero plastic look!)
          float crack = 1.0 - smoothstep(0.0, 0.28, nTex.a);
          float internalGlow = (0.25 + 0.75 * heightGrad) * (0.45 + 0.55 * nTex.r);
          baseCol = mix(uDarkColor * 0.9, uMineralColor * 1.05, internalGlow * 0.78);
          // Internal refracted violet-ice fracture veins + razor frost-white tip edges
          baseCol += uAccentColor * crack * 0.62 * heightGrad;
          baseCol += uHotColor * (fresnel * 0.85 + pow(heightGrad, 3.2) * 0.52 + uPulse * 0.45);
        }

        // Subtle rim highlight & dissolve burning edge
        baseCol += uHotColor * fresnel * 0.36 * heightGrad;
        if (uDissolve > 0.02) {
          float dEdge = 1.0 - smoothstep(0.0, 0.12, nTex.a - uDissolve * 1.05);
          baseCol += uHotColor * 1.35 * dEdge;
        }

        gl_FragColor = vec4(baseCol, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: (options?.opacity ?? 1.0) < 0.99,
    depthWrite: (options?.opacity ?? 1.0) >= 0.99,
    side: THREE.DoubleSide,
  });
}

/**
 * 19. Ground Scorch & Carved Daoist Seal Stamp Shader (NormalBlending · T3 Ground Contact):
 * Bolts skills firmly onto the bluestone floor with dark charred ink cracks + optional
 * DaoistGlyphAtlas quadrant carving (strictly NormalBlending so it never whiteouts T0 Boss rings!).
 */
export function createGroundScorchGlyphShaderMaterial(
  triad: DunhuangTriad,
  options?: {
    glyphQuad?: [0 | 1, 0 | 1] | null;
    glyphIntensity?: number;
    crackIntensity?: number;
    opacity?: number;
  }
): THREE.ShaderMaterial {
  const scorchTex = getVfxPbrTexturePack().scorchPacked;
  const glyphTex = getDaoistGlyphAtlasTexture();
  const q = options?.glyphQuad ?? null;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScorchTex: { value: scorchTex },
      uGlyphTex: { value: glyphTex },
      uDarkColor: { value: new THREE.Color(triad.darkHex) },
      uMineralColor: { value: new THREE.Color(triad.mineralHex) },
      uHotColor: { value: new THREE.Color(triad.hotHex) },
      uGlyphOffset: { value: new THREE.Vector2(q ? q[0] * 0.5 : 0, q ? (1 - q[1]) * 0.5 : 0) },
      uUseGlyph: { value: q ? 1.0 : 0.0 },
      uGlyphIntensity: { value: options?.glyphIntensity ?? 0.92 },
      uCrackIntensity: { value: options?.crackIntensity ?? 0.95 },
      uOpacity: { value: options?.opacity ?? 0.92 },
      uDissolve: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uScorchTex;
      uniform sampler2D uGlyphTex;
      uniform vec3 uDarkColor;
      uniform vec3 uMineralColor;
      uniform vec3 uHotColor;
      uniform vec2 uGlyphOffset;
      uniform float uUseGlyph;
      uniform float uGlyphIntensity;
      uniform float uCrackIntensity;
      uniform float uOpacity;
      uniform float uDissolve;

      varying vec2 vUv;

      void main() {
        vec4 sc = texture2D(uScorchTex, vUv);
        float scorch = sc.r;
        float crack = sc.g;
        float debris = sc.b;

        float glyph = 0.0;
        if (uUseGlyph > 0.5) {
          // Sample selected 2x2 quadrant scaled slightly inside crater
          vec2 gLocal = (vUv - 0.5) * 1.28 + 0.5;
          if (gLocal.x >= 0.0 && gLocal.x <= 1.0 && gLocal.y >= 0.0 && gLocal.y <= 1.0) {
            vec2 gUv = uGlyphOffset + gLocal * 0.5;
            glyph = texture2D(uGlyphTex, gUv).r;
          }
        }

        float baseDensity = max(scorch, max(crack * 0.95, max(debris * 0.7, glyph * 0.85)));
        float cut = uDissolve * 0.92 + 0.04;
        float alpha = smoothstep(cut, cut + 0.16, baseDensity);
        if (alpha < 0.02) discard;

        float pulse = 0.76 + 0.24 * sin(uTime * 6.0);
        vec3 col = uDarkColor * (0.55 + 0.45 * (1.0 - scorch));
        // Glow strictly inside hairline cracks & carved glyph grooves (keeping <= 0.65 T3 floor restraint)
        float glowMask = clamp(crack * uCrackIntensity * pulse + glyph * uGlyphIntensity * (0.72 + 0.28 * pulse), 0.0, 1.0);
        col = mix(col, uMineralColor * 1.05, glowMask * 0.82);
        col += uHotColor * pow(glowMask, 2.4) * 0.68;

        gl_FragColor = vec4(col, alpha * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}
