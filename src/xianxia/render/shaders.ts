import * as THREE from 'three';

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
        float ndotv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndotv, 2.2);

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
export function createEnergyRibbonShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.88 },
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

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.005) discard;

        // Cross-width coordinate: 0 at ribbon spine -> 1 at outer feathered edges
        float dist = abs(vUv.y - 0.5) * 2.0;
        float edgeFeather = pow(clamp(1.0 - dist, 0.0, 1.0), 1.85);
        float fineCore = exp(-dist * dist * 16.0);

        // Along-tail coordinate: u=0 at sword hilt -> u=1 at tail tip
        float headJoin = smoothstep(0.0, 0.06, vUv.x);
        float tailFade = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.35);

        // Flowing celestial qi wave shimmer gliding down the trail
        float ripple = 0.84 + 0.16 * sin(vUv.x * 16.0 - uTime * 14.0 + dist * 2.6);

        float alpha = edgeFeather * headJoin * tailFade * ripple * vAlpha * uOpacity;
        if (alpha <= 0.01) discard;

        // White-hot fine spine core blending cleanly into saturated elemental outer aura
        vec3 hotCore = vec3(1.16, 1.18, 1.22);
        vec3 col = mix(vColor * 1.05, hotCore, fineCore * 0.68 * tailFade);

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
        float ndotv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndotv, 2.0);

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
        float tightRim = pow(1.0 - ndotv, 2.35);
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
        float fresnel = pow(1.0 - abs(dot(N, V)), 1.9);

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
export function createElementalFieldGroundShaderMaterial(
  fieldTex: THREE.DataTexture,
  frostTex: THREE.Texture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFieldMap: { value: fieldTex },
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
        float fire = field.r;
        float ice = field.g;
        float thunder = field.b;
        float aux = field.a;

        float peak = max(max(fire, ice), max(thunder, aux));
        if (peak < 0.03) discard;

        // Soft arena border vignette so painted field cells fade cleanly at bridge edges
        float edgeMask =
          smoothstep(0.0, 0.035, fieldUv.x) *
          smoothstep(1.0, 0.965, fieldUv.x) *
          smoothstep(0.0, 0.055, fieldUv.y) *
          smoothstep(1.0, 0.945, fieldUv.y);

        // Multi-scale tiled glacial crack sampling (zero circular stamp repeat!)
        vec2 fUvA = fract(vWorldPos.xz * 0.145);
        vec2 fUvB = fract(vec2(vWorldPos.x * 0.11 + vWorldPos.z * 0.09, vWorldPos.z * 0.12 - vWorldPos.x * 0.08));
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

        // Clean weighted NormalBlending composite (never whiteouts even when all 4 layers overlap!)
        float totalW = iceAlpha + fireAlpha + thunderAlpha + poisonAlpha + flashAlpha + 0.0001;
        vec3 col =
          (iceCol * iceAlpha +
            fireCol * fireAlpha +
            thunderCol * thunderAlpha +
            poisonCol * poisonAlpha +
            flashCol * flashAlpha) / totalW;

        float alpha = clamp(max(max(iceAlpha, fireAlpha), max(thunderAlpha, max(poisonAlpha, flashAlpha))) + 0.14 * min(iceAlpha, thunderAlpha), 0.0, 0.76) * edgeMask;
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
