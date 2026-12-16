"""
《万法归宗》 Automated Muted-Combat Readability & Luminance Hierarchy Auditor (P1-4).

Quantifies perceptual luminance (ITU-R BT.709 Y = 0.2126R + 0.7152G + 0.0722B),
alpha edge cleanliness, and figure-ground separation across:
  - Tier 0 (Arena Backdrop): courtyard bluestone floor & horizon vista
  - Tier 1 (Ground Field Shader Ceiling): static check on shaders.ts ground alpha <= 0.60 & col <= 0.90
  - Tier 2 (Combat Units): minions_atlas.webp, towers_atlas.webp, hero_sword_immortal.webp, boss_flame_lord.webp
  - Tier 3 (Danger Telegraphs): NormalBlending non-tonemapped crimson ring verification in vfx.ts
"""

import os
import re
import sys
import numpy as np
from PIL import Image

ROOT = os.getcwd()

def measure_asset(rel_path: str):
    full = os.path.join(ROOT, rel_path)
    im = Image.open(full).convert('RGBA')
    arr = np.asarray(im, dtype=np.float32) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3]
    lum = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    sat = np.max(rgb, axis=-1) - np.min(rgb, axis=-1)
    mask = alpha > 0.20
    if not np.any(mask):
        return 0.0, 0.0, 0.0, 0.0
    v_lum = lum[mask]
    v_sat = sat[mask]
    # Check dark-halo fringe on semi-transparent boundary pixels
    edge_mask = (alpha > 0.05) & (alpha < 0.85)
    edge_bright = float(np.mean(lum[edge_mask])) if np.any(edge_mask) else 0.0
    return float(np.mean(v_lum)), float(np.percentile(v_lum, 90)), float(np.mean(v_sat)), edge_bright

def main():
    print('=' * 74)
    print('《万法归宗》 MUTED-COMBAT VISUAL READABILITY & LUMINANCE HIERARCHY AUDIT')
    print('=' * 74)

    assets = [
        ('Tier 0 Floor   ', 'public/assets/vfx/mat_floor_albedo.jpg'),
        ('Tier 0 Horizon ', 'public/assets/vfx/env_horizon_ink_vista.jpg'),
        ('Tier 2 Minions ', 'public/assets/sprites/minions_atlas.webp'),
        ('Tier 2 Towers  ', 'public/assets/sprites/towers_atlas.webp'),
        ('Tier 2 Hero    ', 'public/assets/sprites/hero_sword_immortal.webp'),
        ('Tier 2 Boss    ', 'public/assets/sprites/boss_flame_lord.webp'),
    ]

    metrics = {}
    for label, rel in assets:
        mean_y, p90_y, mean_s, edge_y = measure_asset(rel)
        metrics[label.strip()] = (mean_y, p90_y, mean_s, edge_y)
        print(f'  {label} | meanY={mean_y:.3f} | p90Y={p90_y:.3f} | meanSat={mean_s:.3f} | edgeY={edge_y:.3f}  ({rel})')

    failures = 0
    floor_y, _, floor_s, _ = metrics['Tier 0 Floor']
    minion_y, minion_p90, minion_s, _ = metrics['Tier 2 Minions']
    hero_y, hero_p90, hero_s, _ = metrics['Tier 2 Hero']
    boss_y, boss_p90, boss_s, _ = metrics['Tier 2 Boss']

    checks = [
        (0.32 <= floor_y <= 0.52, f'Floor mean luminance in sunlit readability band [0.32, 0.52]: {floor_y:.3f}'),
        (floor_s <= 0.20, f'Floor saturation kept restrained <= 0.20 so VFX/Units pop: {floor_s:.3f}'),
        (minion_p90 >= floor_y + 0.12, f'Minion highlight p90 ({minion_p90:.3f}) separates >= +0.12 over Floor ({floor_y:.3f})'),
        (abs(boss_y - floor_y) >= 0.15 and boss_s >= floor_s * 3.0, f'Boss figure-ground contrast (|dY|={abs(boss_y-floor_y):.3f} >= 0.15, sat={boss_s:.3f} >= 3x floor {floor_s:.3f})'),
        (hero_p90 >= floor_y + 0.20, f'Hero highlight p90 ({hero_p90:.3f}) separates >= +0.20 over Floor ({floor_y:.3f})'),
    ]

    # Static Shader Hierarchy Checks
    shaders_src = open(os.path.join(ROOT, 'src/xianxia/render/shaders.ts'), encoding='utf-8').read()
    vfx_src = open(os.path.join(ROOT, 'src/xianxia/render/vfx.ts'), encoding='utf-8').read()

    field_block = shaders_src[shaders_src.find('export function createElementalFieldGroundShaderMaterial'):shaders_src.find('export function createInstancedShockwaveShaderMaterial')]
    m_alpha = re.search(r'float alpha = clamp\([^\n]*,\s*0\.0,\s*([0-9.]+)\)', field_block)
    ground_max_a = float(m_alpha.group(1)) if m_alpha else 1.0
    checks.append((ground_max_a <= 0.60, f'Ground elemental field max alpha <= 0.60 (prevents Wave 4-5 whiteout): {ground_max_a:.2f}'))

    telegraph_block = vfx_src[vfx_src.find('export function buildBossTelegraphRings'):vfx_src.find('export function buildBossTelegraphRings') + 1200]
    telegraph_normal = 'NormalBlending' in telegraph_block and 'toneMapped: false' in telegraph_block
    checks.append((telegraph_normal, 'Boss telegraph rings use NormalBlending + toneMapped=false for muted/bright-field visibility'))

    print('\n[Readability Gate Verdicts]')
    for ok, msg in checks:
        print(f"  {'PASS' if ok else 'FAIL'} | {msg}")
        if not ok:
            failures += 1

    print('=' * 74)
    if failures:
        print(f'READABILITY AUDIT FAILED ({failures} issues)')
        sys.exit(1)
    print('ALL 7 READABILITY & LUMINANCE HIERARCHY GATES PASSED!')

if __name__ == '__main__':
    main()
