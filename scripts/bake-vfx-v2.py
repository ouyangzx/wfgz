#!/usr/bin/env python3
"""
High-Craft AI-Driven VFX & Weapon/Dragon PBR Baker v2 for 《万法归宗》.
Bakes our 5 freshly generated Nano Banana master plates into production-ready,
UV-locked, compact assets under `public/assets/vfx/` (subpackage `vfx_pbr`):
  1. `mat_dragon_{albedo,normal,roughness,emissive}` — Fine pointed ice-jade dragon scales (ZERO fish belly!).
  2. `mat_sword_{albedo,normal,roughness,emissive}`  — Xuan-Tie Damascus steel + Yunlei gold filigree + honed edges.
  3. `vfx_ribbon_packed.webp`                        — Monochrome calligraphy flying-white ribbon (R=shape, G=core, B=sparks, A=alpha).
  4. `vfx_scorch_packed.webp`                        — Radial shattered stone impact crater (R=scorch, G=cracks, B=debris, A=alpha).
  5. `vfx_lightning_arc.webp`                        — Seamless horizontal crackling heavenly thunder arc.
Also emits a dark `#0f172a` visual QA contact sheet for mandatory visual inspection before mounting.
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "public" / "assets" / "vfx"


def smoothstep(edge0, edge1, x: np.ndarray) -> np.ndarray:
    diff = edge1 - edge0
    if isinstance(diff, (int, float)):
        safe_diff = 1e-6 if abs(diff) < 1e-6 else diff
    else:
        safe_diff = np.where(np.abs(diff) < 1e-6, 1e-6, diff)
    t = np.clip((x - edge0) / safe_diff, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def load_rgb(path: Path, size: tuple[int, int] | None = None) -> np.ndarray:
    im = Image.open(path).convert("RGB")
    if size is not None:
        im = im.resize(size, Image.Resampling.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def bake_normal_from_height(height: np.ndarray, strength: float = 4.6, wrap: bool = True) -> np.ndarray:
    pad = 16
    mode = "wrap" if wrap else "edge"
    hp = np.pad(height.astype(np.float32), pad, mode=mode)
    h_fine = cv2.GaussianBlur(hp, (0, 0), 0.6)
    h_med = cv2.GaussianBlur(hp, (0, 0), 1.6)
    h_macro = cv2.GaussianBlur(hp, (0, 0), 3.6)

    gx = (
        cv2.Scharr(h_fine, cv2.CV_32F, 1, 0) * 0.55
        + cv2.Scharr(h_med, cv2.CV_32F, 1, 0) * 0.30
        + cv2.Scharr(h_macro, cv2.CV_32F, 1, 0) * 0.15
    ) / 32.0
    gy = (
        cv2.Scharr(h_fine, cv2.CV_32F, 0, 1) * 0.55
        + cv2.Scharr(h_med, cv2.CV_32F, 0, 1) * 0.30
        + cv2.Scharr(h_macro, cv2.CV_32F, 0, 1) * 0.15
    ) / 32.0

    gx = gx[pad:-pad, pad:-pad] * strength
    gy = gy[pad:-pad, pad:-pad] * strength

    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    inv = 1.0 / (np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6)
    n_rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(n_rgb * 255.0, 0, 255).astype(np.uint8)


def make_seamless_blend(arr: np.ndarray, margin_ratio: float = 0.08) -> np.ndarray:
    """Subtle mirror-edge wrap feathering to eliminate any residual seam on AI tile plates."""
    h, w = arr.shape[:2]
    mx = max(4, int(w * margin_ratio))
    my = max(4, int(h * margin_ratio))

    # Horizontal seam crossfade using shifted copy
    shifted_x = np.roll(arr, w // 2, axis=1)
    x_lin = np.linspace(0.0, 1.0, w, endpoint=False, dtype=np.float32)
    # 0 near edges (0 and 1), 1 in interior
    wx = smoothstep(0.0, margin_ratio, np.minimum(x_lin, 1.0 - x_lin))
    if arr.ndim == 3:
        wx = wx[None, :, None]
    else:
        wx = wx[None, :]
    out = arr * wx + shifted_x * (1.0 - wx)

    shifted_y = np.roll(out, h // 2, axis=0)
    y_lin = np.linspace(0.0, 1.0, h, endpoint=False, dtype=np.float32)
    wy = smoothstep(0.0, margin_ratio, np.minimum(y_lin, 1.0 - y_lin))
    if arr.ndim == 3:
        wy = wy[:, None, None]
    else:
        wy = wy[:, None]
    return out * wy + shifted_y * (1.0 - wy)


def save_jpg(arr: np.ndarray, path: Path, quality: int = 86) -> int:
    u8 = np.clip(arr * 255.0, 0, 255).astype(np.uint8) if arr.dtype != np.uint8 else arr
    Image.fromarray(u8).save(path, format="JPEG", quality=quality, optimize=True)
    return path.stat().st_size


def save_webp(arr: np.ndarray, path: Path, quality: int = 86) -> int:
    u8 = np.clip(arr * 255.0, 0, 255).astype(np.uint8) if arr.dtype != np.uint8 else arr
    Image.fromarray(u8).save(path, format="WEBP", quality=quality, method=5)
    return path.stat().st_size


def bake_dragon_pbr(src_path: Path, size: int = 512) -> dict[str, np.ndarray]:
    raw = load_rgb(src_path, (size, size))
    # Subtle luminance & sapphire-jade richness boost while preserving crisp indigo crevices
    lum = 0.299 * raw[..., 0] + 0.587 * raw[..., 1] + 0.114 * raw[..., 2]

    # Deepen crevices slightly, enrich crystal cerulean body & crisp frosty tips
    albedo = raw.copy()
    albedo[..., 0] = np.clip(np.power(raw[..., 0], 1.06) * 0.92, 0.0, 1.0)
    albedo[..., 1] = np.clip(np.power(raw[..., 1], 0.96) * 1.06, 0.0, 1.0)
    albedo[..., 2] = np.clip(np.power(raw[..., 2], 0.90) * 1.14, 0.0, 1.0)

    # Dorsal subtle icy meridian gleam along v=0 / v=1 (top spine) without any fish belly stripe!
    y_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    d_dorsal = np.minimum(y_lin, 1.0 - y_lin)[:, None]
    dorsal_glow = np.exp(-np.square(d_dorsal / 0.045))
    albedo = np.clip(
        albedo + dorsal_glow[..., None] * np.array([0.08, 0.24, 0.34], dtype=np.float32) * (0.35 + 0.65 * lum[..., None]),
        0.0,
        0.96,
    )

    # Height from scale body + high-frequency frost ridge detail -> crisp tangent normal
    blur_macro = cv2.GaussianBlur(lum, (0, 0), 4.0)
    detail = np.clip(lum - blur_macro, -0.35, 0.35)
    height = np.clip(lum * 0.78 + detail * 0.55 + 0.12, 0.0, 1.0)
    normal_u8 = bake_normal_from_height(height, strength=5.2, wrap=True)

    # Roughness: glossy glacial scale bevels (0.20), matte dark crevices (0.72)
    rough = np.clip(0.74 - smoothstep(0.18, 0.82, lum) * 0.54, 0.18, 0.76)
    rough_rgb = np.repeat(rough[..., None], 3, axis=-1)

    # Selective Emissive: strictly bright frost tips & internal glacial veins (< 14% energy)
    tip_glow = smoothstep(0.62, 0.94, lum)
    vein_hi = smoothstep(0.09, 0.26, detail) * smoothstep(0.32, 0.72, lum)
    em_mask = np.clip(tip_glow * 0.68 + vein_hi * 0.55 + dorsal_glow * tip_glow * 0.5, 0.0, 1.0)
    emissive = np.stack(
        [em_mask * 0.32, em_mask * 0.84, em_mask * 1.0],
        axis=-1,
    )

    s1 = save_jpg(albedo, OUT_DIR / "mat_dragon_albedo.jpg", quality=82)
    s2 = save_webp(normal_u8, OUT_DIR / "mat_dragon_normal.webp", quality=84)
    s3 = save_jpg(rough_rgb, OUT_DIR / "mat_dragon_roughness.jpg", quality=72)
    s4 = save_jpg(emissive, OUT_DIR / "mat_dragon_emissive.jpg", quality=72)
    print(f"[Dragon PBR] albedo={s1/1024:.1f}KB normal={s2/1024:.1f}KB rough={s3/1024:.1f}KB emissive={s4/1024:.1f}KB")
    return {"albedo": albedo, "normal": normal_u8, "emissive": emissive}


def bake_sword_pbr(src_path: Path, size: int = 512) -> dict[str, np.ndarray]:
    raw = load_rgb(src_path, (size, size))
    # Ensure horizontal/vertical seamlessness on forged grain
    steel = make_seamless_blend(raw, margin_ratio=0.05)

    y_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    x_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    u, v = np.meshgrid(x_lin, y_lin)

    # Extract AI gold filigree mask (where R > B + 0.06 in the Damascus plate!)
    gold_score = np.clip((steel[..., 0] - steel[..., 2]) * 4.5 + (steel[..., 1] - steel[..., 2]) * 2.0, 0.0, 1.0)
    ai_gold = smoothstep(0.24, 0.68, gold_score)
    steel_lum = 0.299 * steel[..., 0] + 0.587 * steel[..., 1] + 0.114 * steel[..., 2]

    # UV-locked 8-Facet Han-Jian blade anatomy:
    # u=0.0 & 0.5 => recessed Xuan-Tie fuller; u=0.25 & 0.75 => honed mirror-silver cutting edges
    d_fuller = np.minimum(np.minimum(np.abs(u - 0.0), np.abs(u - 0.5)), np.abs(u - 1.0))
    d_edge = np.minimum(np.abs(u - 0.25), np.abs(u - 0.75))
    d_ridge = np.abs(((u * 4.0) % 1.0) - 0.5) * 0.25

    # Delicate wavy quench Hamon line near the razor edges
    hamon_w = 0.054 + 0.009 * np.sin(v * 2.0 * math.pi * 6.0 + steel_lum * 3.0) + 0.004 * np.sin(v * 2.0 * math.pi * 15.0)
    edge_zone = 1.0 - smoothstep(hamon_w - 0.012, hamon_w + 0.005, d_edge)
    hamon_mist = np.exp(-np.square((d_edge - hamon_w) / 0.009))
    razor_edge = 1.0 - smoothstep(0.0, 0.018, d_edge)

    fuller_zone = 1.0 - smoothstep(0.036, 0.052, d_fuller)
    fuller_rail = np.exp(-np.square((d_fuller - 0.055) / 0.006))
    ridge_crest = np.exp(-np.square(d_ridge / 0.012)) * (1.0 - fuller_zone) * (1.0 - edge_zone * 0.65)

    # Fine star-constellation inlaid gold runes strictly inside central fuller
    rune_canvas = np.zeros((size, size), dtype=np.float32)
    for fu in (0.0, 0.5):
        cx = fu * size
        for ox in (-size, 0, size):
            xi = int(round(cx + ox))
            if -12 <= xi <= size + 12:
                cv2.line(rune_canvas, (xi, 0), (xi, size), 0.52, 1, lineType=cv2.LINE_AA)
                for m in range(7):
                    yc = int(round((m + 0.5) * (size / 7.0)))
                    pts = np.array([[xi, yc - 8], [xi + 5, yc], [xi, yc + 8], [xi - 5, yc]], dtype=np.int32)
                    cv2.polylines(rune_canvas, [pts], True, 0.95, 1, lineType=cv2.LINE_AA)
                    cv2.circle(rune_canvas, (xi, yc), 2, 1.0, -1, lineType=cv2.LINE_AA)

    # Compose aristocratic dark cold forged Damascus steel + gleaming silver honed edges + inlaid antique gold
    albedo = steel.copy()
    # Slight cool steel lift so forged ripples stay crisp and legible in sunlit arena
    albedo[..., 0] = np.clip(albedo[..., 0] * 1.12 + 0.03, 0.0, 1.0)
    albedo[..., 1] = np.clip(albedo[..., 1] * 1.16 + 0.04, 0.0, 1.0)
    albedo[..., 2] = np.clip(albedo[..., 2] * 1.24 + 0.06, 0.0, 1.0)

    # Deepen recessed Xuan-Tie fuller & highlight golden fuller rails + star runes
    col_fuller = np.array([0.055, 0.075, 0.115], dtype=np.float32)
    col_gold = np.array([0.96, 0.76, 0.30], dtype=np.float32)
    col_gold_hot = np.array([1.0, 0.92, 0.58], dtype=np.float32)
    col_silver = np.array([0.82, 0.89, 0.96], dtype=np.float32)

    albedo = albedo * (1.0 - fuller_zone[..., None] * 0.72) + col_fuller * (fuller_zone[..., None] * 0.72)
    albedo = albedo * (1.0 - fuller_rail[..., None] * 0.78) + col_gold * (fuller_rail[..., None] * 0.78)

    fuller_rune_mask = np.clip((rune_canvas + ai_gold * 0.75) * fuller_zone, 0.0, 1.0)
    albedo = albedo * (1.0 - fuller_rune_mask[..., None]) + col_gold_hot * fuller_rune_mask[..., None]

    # Bevel ridge highlight + mirror frost-silver cutting edge
    albedo = np.clip(albedo + ridge_crest[..., None] * np.array([0.14, 0.18, 0.22], dtype=np.float32), 0.0, 1.0)
    albedo = albedo * (1.0 - edge_zone[..., None] * 0.84) + col_silver * (edge_zone[..., None] * 0.84)
    albedo = np.clip(
        albedo
        + hamon_mist[..., None] * np.array([0.12, 0.16, 0.20], dtype=np.float32)
        + razor_edge[..., None] * 0.08,
        0.0,
        0.95,
    )

    # Height & Normal
    blur_s = cv2.GaussianBlur(steel_lum, (0, 0), 3.0)
    grain_hi = np.clip(steel_lum - blur_s, -0.3, 0.3)
    height = np.clip(
        0.52
        + grain_hi * 0.45
        + ai_gold * 0.14
        + ridge_crest * 0.16
        - fuller_zone * 0.36
        + fuller_rail * 0.15
        + fuller_rune_mask * 0.18
        - razor_edge * 0.08,
        0.0,
        1.0,
    )
    normal_u8 = bake_normal_from_height(height, strength=4.8, wrap=True)

    # Roughness: gleaming honed cutting edge (0.16), forged satin steel (0.34), recessed matte fuller (0.64)
    rough = np.clip(
        0.38
        - grain_hi * 0.22
        - ridge_crest * 0.10
        - edge_zone * 0.18
        - ai_gold * 0.12
        + fuller_zone * 0.28
        - fuller_rune_mask * 0.24,
        0.15,
        0.72,
    )
    rough_rgb = np.repeat(rough[..., None], 3, axis=-1)

    # Selective Emissive: inlaid fuller runes + subtle AI cloud-scroll gold filigree veins!
    em_gold = np.clip(fuller_rune_mask * 0.92 + fuller_rail * 0.26 + ai_gold * (1.0 - edge_zone) * 0.42, 0.0, 1.0)
    em_halo = cv2.GaussianBlur(em_gold, (0, 0), 1.6)
    emissive = np.clip(
        em_gold[..., None] * np.array([1.0, 0.80, 0.34], dtype=np.float32)
        + em_halo[..., None] * np.array([0.82, 0.56, 0.18], dtype=np.float32) * 0.28
        + razor_edge[..., None] * np.array([0.16, 0.24, 0.30], dtype=np.float32),
        0.0,
        1.0,
    )

    s1 = save_jpg(albedo, OUT_DIR / "mat_sword_albedo.jpg", quality=82)
    s2 = save_webp(normal_u8, OUT_DIR / "mat_sword_normal.webp", quality=84)
    s3 = save_jpg(rough_rgb, OUT_DIR / "mat_sword_roughness.jpg", quality=72)
    s4 = save_jpg(emissive, OUT_DIR / "mat_sword_emissive.jpg", quality=72)
    print(f"[Sword PBR]  albedo={s1/1024:.1f}KB normal={s2/1024:.1f}KB rough={s3/1024:.1f}KB emissive={s4/1024:.1f}KB")
    return {"albedo": albedo, "normal": normal_u8, "emissive": emissive}


def bake_ribbon_packed(src_path: Path, size: int = 512) -> np.ndarray:
    raw = load_rgb(src_path)
    lum = np.max(raw, axis=-1)

    # Tightly crop vertical bounding box of the brush stroke so it fills 82% of UV height cleanly!
    row_max = lum.max(axis=1)
    active_rows = np.where(row_max > 0.045)[0]
    y0 = max(0, int(active_rows[0]) - 18) if len(active_rows) else 0
    y1 = min(lum.shape[0], int(active_rows[-1]) + 18) if len(active_rows) else lum.shape[0]
    col_max = lum.max(axis=0)
    active_cols = np.where(col_max > 0.045)[0]
    x0 = max(0, int(active_cols[0]) - 24) if len(active_cols) else 0
    x1 = min(lum.shape[1], int(active_cols[-1]) + 6) if len(active_cols) else lum.shape[1]

    cropped = lum[y0:y1, x0:x1]
    # Place inside a 512x512 canvas with safe vertical margins (8% top/bottom) and flush leading tip near x=0.98
    canvas = np.zeros((size, size), dtype=np.float32)
    target_h = int(size * 0.84)
    target_w = int(size * 0.96)
    resized = cv2.resize(cropped, (target_w, target_h), interpolation=cv2.INTER_AREA)
    oy = (size - target_h) // 2
    ox = size - target_w - int(size * 0.015)
    canvas[oy : oy + target_h, ox : ox + target_w] = resized

    # Clean black floor suppression so pure black background never ghosts
    clean = smoothstep(0.04, 0.92, canvas)

    # Vertical & left-edge feathering so zero rectangle seams ever appear on 3D ribbons
    y_lin = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x_lin = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    v_fade = smoothstep(0.0, 0.10, y_lin) * smoothstep(1.0, 0.90, y_lin)
    l_fade = smoothstep(0.0, 0.08, x_lin)
    shape = np.clip(clean * v_fade * l_fade, 0.0, 1.0)

    # Channel packing strictly matching `createPainterlyErosionRibbonMaterial`:
    # R = primary calligraphy brush silhouette
    # G = razor white-hot inner spearhead & core spine
    # B = crisp high-frequency dry-brush flicks & ink sparks
    # A = clean opacity
    r_ch = np.power(shape, 0.82)
    g_ch = np.power(shape, 2.05)
    blur = cv2.GaussianBlur(shape, (0, 0), 3.2)
    b_ch = np.clip(np.maximum(0.0, shape - blur) * 3.6 + np.power(shape, 1.4) * 0.35, 0.0, 1.0)
    a_ch = np.clip(r_ch * 1.08, 0.0, 1.0)

    rgba = np.stack([r_ch, g_ch, b_ch, a_ch], axis=-1)
    sz = save_webp(rgba, OUT_DIR / "vfx_ribbon_packed.webp", quality=86)
    print(f"[Ribbon VFX] vfx_ribbon_packed.webp={sz/1024:.1f}KB")
    return rgba


def bake_scorch_packed(src_path: Path, size: int = 512) -> np.ndarray:
    raw = load_rgb(src_path, (size, size))
    lum = 0.299 * raw[..., 0] + 0.587 * raw[..., 1] + 0.114 * raw[..., 2]

    # Radial feather mask guaranteeing zero square border on stone plaza
    lin = np.linspace(-1.0, 1.0, size, dtype=np.float32)
    xx, yy = np.meshgrid(lin, lin)
    rad = np.sqrt(xx * xx + yy * yy)
    radial_fade = 1.0 - smoothstep(0.74, 0.97, rad)

    # Extract distinct layers strictly matching `createGroundScorchGlyphShaderMaterial`:
    # G = razor glowing white cracks (high luminance peaks)
    # B = broken stone shards & carved Shang-Zhou ring fragments (midtones)
    # R = dark scorch crater silhouette (broad radial + cracked stone footprint)
    cracks = smoothstep(0.54, 0.92, lum) * radial_fade
    debris = smoothstep(0.14, 0.56, lum) * (1.0 - cracks * 0.45) * radial_fade
    crater_blur = cv2.GaussianBlur(smoothstep(0.07, 0.42, lum), (0, 0), 6.0)
    scorch = np.clip(np.maximum(crater_blur * 0.92, debris * 0.95) * radial_fade, 0.0, 1.0)
    alpha = np.clip(np.maximum(scorch, np.maximum(cracks, debris)), 0.0, 1.0)

    rgba = np.stack([scorch, cracks, debris, alpha], axis=-1)
    sz = save_webp(rgba, OUT_DIR / "vfx_scorch_packed.webp", quality=84)
    print(f"[Scorch VFX] vfx_scorch_packed.webp={sz/1024:.1f}KB")
    return rgba


def bake_lightning_arc(src_path: Path, w: int = 512, h: int = 256) -> np.ndarray:
    raw = load_rgb(src_path)
    lum = np.max(raw, axis=-1)

    # Crop central lightning band vertically so the bolt occupies ~82% height with clean margins
    row_max = lum.max(axis=1)
    active_rows = np.where(row_max > 0.05)[0]
    y0 = max(0, int(active_rows[0]) - 22) if len(active_rows) else int(lum.shape[0] * 0.25)
    y1 = min(lum.shape[0], int(active_rows[-1]) + 22) if len(active_rows) else int(lum.shape[0] * 0.75)
    band = lum[y0:y1, :]
    resized = cv2.resize(band, (w, h), interpolation=cv2.INTER_AREA)

    # Suppress dark compression noise and ensure clean vertical zero edges
    clean = smoothstep(0.05, 0.96, resized)
    y_lin = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    v_fade = smoothstep(0.0, 0.11, y_lin) * smoothstep(1.0, 0.89, y_lin)
    bolt = np.clip(clean * v_fade, 0.0, 1.0)

    # Make horizontally seamless for scrolling beams via gentle 6% wrap crossfade
    shifted = np.roll(bolt, w // 2, axis=1)
    x_lin = np.linspace(0.0, 1.0, w, endpoint=False, dtype=np.float32)[None, :]
    wx = smoothstep(0.0, 0.06, np.minimum(x_lin, 1.0 - x_lin))
    seamless = bolt * wx + shifted * (1.0 - wx)

    # Crisp white-hot core + electric blue-white corona encoded into RGBA (pure monochrome tint-ready!)
    core = np.power(seamless, 0.72)
    rgba = np.stack([core, core, core, np.clip(np.power(seamless, 0.65), 0.0, 1.0)], axis=-1)
    sz = save_webp(rgba, OUT_DIR / "vfx_lightning_arc.webp", quality=82)
    print(f"[Lightning]  vfx_lightning_arc.webp={sz/1024:.1f}KB")
    return rgba


def build_dark_qa_sheet(
    dragon: dict[str, np.ndarray],
    sword: dict[str, np.ndarray],
    ribbon: np.ndarray,
    scorch: np.ndarray,
    lightning: np.ndarray,
    qa_out: Path,
) -> None:
    bg = (15, 23, 42)
    tile = 256
    pad = 16
    cols = 4
    rows = 2
    canvas = Image.new("RGB", (cols * (tile + pad) + pad, rows * (tile + pad + 24) + pad), bg)
    draw = ImageDraw.Draw(canvas)

    def to_pil(arr: np.ndarray, tint: tuple[float, float, float] | None = None) -> Image.Image:
        if arr.dtype == np.uint8:
            im = Image.fromarray(arr)
        elif arr.shape[-1] == 4:
            # Preview alpha-blended onto dark #0f172a slate
            a = arr[..., 3:4]
            if tint is not None:
                rgb = arr[..., 0:1] * np.array(tint, dtype=np.float32) + arr[..., 1:2] * np.array([1.0, 0.96, 0.86], dtype=np.float32) * 0.65
                rgb = np.clip(rgb, 0.0, 1.0)
            else:
                rgb = arr[..., :3]
            bg_arr = np.array([15 / 255.0, 23 / 255.0, 42 / 255.0], dtype=np.float32)
            comp = np.clip(bg_arr * (1.0 - a) + rgb * a, 0.0, 1.0)
            im = Image.fromarray((comp * 255.0).round().astype(np.uint8))
        else:
            im = Image.fromarray((np.clip(arr, 0.0, 1.0) * 255.0).round().astype(np.uint8))
        return im.resize((tile, tile), Image.Resampling.LANCZOS)

    # Synthesize realistic tinted previews for packed ribbon & scorch + lightning!
    ribbon_gold = to_pil(ribbon, tint=(0.95, 0.68, 0.18))
    ribbon_ice = to_pil(ribbon, tint=(0.25, 0.85, 1.0))

    # Scorch preview: dark stone crater + blazing molten cracks
    s_a = scorch[..., 3:4]
    s_rgb = np.clip(
        scorch[..., 0:1] * np.array([0.16, 0.14, 0.18])
        + scorch[..., 2:3] * np.array([0.36, 0.34, 0.38])
        + scorch[..., 1:2] * np.array([1.0, 0.68, 0.20]) * 1.3,
        0.0,
        1.0,
    )
    scorch_prev = to_pil(np.concatenate([s_rgb, s_a], axis=-1))

    # Lightning preview tinted violet-gold thunder
    l_rgb = np.clip(
        lightning[..., 0:1] * np.array([0.78, 0.58, 1.0]) + np.power(lightning[..., 0:1], 2.2) * np.array([0.55, 0.50, 0.40]),
        0.0,
        1.0,
    )
    l_prev = to_pil(np.concatenate([l_rgb, lightning[..., 3:4]], axis=-1))

    items = [
        ("1. Dragon Scales Albedo", to_pil(dragon["albedo"])),
        ("2. Dragon Scales Normal", to_pil(dragon["normal"])),
        ("3. Sword Damascus Albedo", to_pil(sword["albedo"])),
        ("4. Sword Damascus Emissive", to_pil(sword["emissive"])),
        ("5. Ink Ribbon (Gold Preview)", ribbon_gold),
        ("6. Ink Ribbon (Frost Preview)", ribbon_ice),
        ("7. Shattered Crater Preview", scorch_prev),
        ("8. Lightning Arc Preview", l_prev),
    ]

    for idx, (label, im) in enumerate(items):
        r = idx // cols
        c = idx % cols
        x = pad + c * (tile + pad)
        y = pad + r * (tile + pad + 24)
        canvas.paste(im, (x, y))
        draw.text((x + 4, y + tile + 5), label, fill=(226, 232, 240))

    qa_out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(qa_out, format="PNG")
    print(f"[QA Sheet]   {qa_out}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--src-dir", type=Path, required=True)
    parser.add_argument("--qa-out", type=Path, required=True)
    args = parser.parse_args()

    def find_latest(prefix: str) -> Path:
        matches = sorted(args.src_dir.glob(f"{prefix}*"), key=lambda p: p.stat().st_mtime, reverse=True)
        if not matches:
            raise FileNotFoundError(f"Missing plate with prefix {prefix} in {args.src_dir}")
        return matches[0]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    dragon = bake_dragon_pbr(find_latest("mat_dragon_scales_v2"))
    sword = bake_sword_pbr(find_latest("mat_sword_steel_v2"))
    ribbon = bake_ribbon_packed(find_latest("vfx_ribbon_brush_v2"))
    scorch = bake_scorch_packed(find_latest("vfx_scorch_crater_v2"))
    lightning = bake_lightning_arc(find_latest("vfx_lightning_arc_v2"))
    build_dark_qa_sheet(dragon, sword, ribbon, scorch, lightning, args.qa_out)


if __name__ == "__main__":
    main()
