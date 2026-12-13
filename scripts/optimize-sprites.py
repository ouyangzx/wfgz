#!/usr/bin/env python3
"""
《万法归宗》HD-2D Sprite Matting, De-Fringing, Quantization & 4×2 Atlas Pipeline
==============================================================================
Reusable Pillow + NumPy texture optimization script conforming to DOC-07:
  - Border flood-fill + smart interior-hole cutout for solid white (#FFFFFF)
    or solid magenta (#FF00FF) studio backgrounds.
  - Edge color decontamination (de-fringing) to eliminate bright halos against
    the dark Guochao Xianxia 3D courtyard.
  - Auto-trim transparent margins + centered fit with safety padding:
      * Bosses: 384×384 RGBA quantized PNG (6% safety margin, ~22–42 KB)
      * Minions Atlas: 1024×512 (4 cols × 2 rows, 256×256 cells, 14px margin, <= 125 KB)
  - 256-color FASTOCTREE RGBA quantization with tRNS alpha snapping
    (>=246 -> 255, <=18 -> 0) and max zlib optimization.

Usage:
  python scripts/optimize-sprites.py --raw-dir <dir_with_raw_pngs> [--optimize-existing] [--preview-dark <out.png>]
  python scripts/optimize-sprites.py --optimize-existing
"""

from __future__ import annotations

import argparse
from collections import deque
import os
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = REPO_ROOT / "public" / "assets" / "sprites"

BOSS_CANVAS_SIZE = 384
BOSS_PADDING_RATIO = 0.06  # 6% safety margin on each side (~23px)

ATLAS_COLS = 4
ATLAS_ROWS = 2
ATLAS_CELL_SIZE = 256
ATLAS_CELL_MARGIN = 14  # 14px inner margin prevents mipmap bleed
ATLAS_WIDTH = ATLAS_COLS * ATLAS_CELL_SIZE   # 1024
ATLAS_HEIGHT = ATLAS_ROWS * ATLAS_CELL_SIZE  # 512

NEW_BOSS_IDS = [
    "boss_xiang_liu",
    "boss_zhu_yin",
    "boss_tao_tie",
    "boss_jiu_wei_hu",
]

# Row 0 (existing 4 minions preserved from legacy 2×2 or current 4×2 atlas)
ROW0_MINION_IDS = [
    "crimson_imp",
    "shadow_runner",
    "venom_crawler",
    "crimson_brute",
]

# Row 1 (4 brand-new Shan Hai Jing tactical minions)
ROW1_MINION_IDS = [
    "minion_bi_fang",   # col 0: bi_fang_spark
    "minion_fei_yi",    # col 1: fei_yi_frost
    "minion_qiong_qi",  # col 2: qiong_qi_raider
    "minion_xuan_gui",  # col 3: xuan_gui_shell
]

# Existing standalone sprites to optimize/de-fringe without upscaling loss
EXISTING_STANDALONE_SPECS: Dict[str, Tuple[int, float, bool]] = {
    # filename: (target_size, padding_ratio, sharpen_subtle)
    "tower_thunder_pagoda.png": (256, 0.04, True),
    "boss_flame_lord.png": (384, 0.05, False),
    "boss_abyss_dragon.png": (320, 0.04, False),
    "boss_ancient_treant.png": (320, 0.04, False),
    "boss_iron_golem.png": (320, 0.04, False),
    "boss_sword_fiend.png": (320, 0.04, False),
    "hero_sword_immortal.png": (256, 0.04, False),
}


def _border_pixels(arr: np.ndarray, strip: int = 3) -> np.ndarray:
    h, w = arr.shape[:2]
    s = max(1, min(strip, h // 8, w // 8))
    parts = [
        arr[:s, :, :].reshape(-1, 4),
        arr[h - s :, :, :].reshape(-1, 4),
        arr[s : h - s, :s, :].reshape(-1, 4),
        arr[s : h - s, w - s :, :].reshape(-1, 4),
    ]
    return np.concatenate(parts, axis=0)


def _detect_background_mode(arr: np.ndarray) -> Tuple[str, np.ndarray]:
    """Return ('transparent' | 'white' | 'magenta' | 'solid', median_bg_rgb)."""
    border = _border_pixels(arr, strip=3)
    transparent_ratio = float(np.mean(border[:, 3] < 20))
    if transparent_ratio > 0.65:
        return "transparent", np.array([255.0, 255.0, 255.0], dtype=np.float32)

    opaque_border = border[border[:, 3] >= 20]
    if len(opaque_border) == 0:
        return "transparent", np.array([255.0, 255.0, 255.0], dtype=np.float32)

    med = np.median(opaque_border[:, :3].astype(np.float32), axis=0)
    r, g, b = float(med[0]), float(med[1]), float(med[2])
    if r > 220 and g > 220 and b > 220:
        return "white", med
    if r > 200 and b > 200 and g < 95:
        return "magenta", med
    return "solid", med


def _color_distance(rgb: np.ndarray, target: np.ndarray) -> np.ndarray:
    diff = rgb.astype(np.float32) - target.reshape(1, 1, 3)
    return np.sqrt(np.sum(diff * diff, axis=2))


def _neighbor_opaque_rgb(rgb: np.ndarray, alpha: np.ndarray, radius: int = 3) -> np.ndarray:
    """Compute weighted average RGB of nearby opaque pixels (alpha >= 210) for edge decontamination."""
    h, w = alpha.shape
    mask = (alpha >= 210).astype(np.float32)
    sum_rgb = np.zeros((h, w, 3), dtype=np.float32)
    sum_w = np.zeros((h, w), dtype=np.float32)

    padded_rgb = np.pad(rgb.astype(np.float32) * mask[:, :, None], ((radius, radius), (radius, radius), (0, 0)), mode="edge")
    padded_m = np.pad(mask, ((radius, radius), (radius, radius)), mode="constant", constant_values=0.0)

    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dy == 0 and dx == 0:
                continue
            dist2 = float(dx * dx + dy * dy)
            weight = 1.0 / (dist2 + 0.5)
            y0 = radius + dy
            x0 = radius + dx
            sum_rgb += padded_rgb[y0 : y0 + h, x0 : x0 + w] * weight
            sum_w += padded_m[y0 : y0 + h, x0 : x0 + w] * weight

    out = rgb.astype(np.float32).copy()
    valid = sum_w > 1e-4
    out[valid] = sum_rgb[valid] / sum_w[valid, None]
    return out


def _remove_small_islands(alpha: np.ndarray, min_pixels: int = 28) -> np.ndarray:
    """Remove tiny disconnected alpha specks outside the main silhouette."""
    h, w = alpha.shape
    fg = alpha > 24
    visited = np.zeros((h, w), dtype=np.bool_)
    out = alpha.copy()

    ys, xs = np.where(fg)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q = deque([(sy, sx)])
        visited[sy, sx] = True
        comp: List[Tuple[int, int]] = []
        while q:
            cy, cx = q.popleft()
            comp.append((cy, cx))
            for ny in (cy - 1, cy, cy + 1):
                if ny < 0 or ny >= h:
                    continue
                for nx in (cx - 1, cx, cx + 1):
                    if nx < 0 or nx >= w:
                        continue
                    if not visited[ny, nx] and fg[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
        if len(comp) < min_pixels:
            for cy, cx in comp:
                out[cy, cx] = 0
    return out


def _dilate_bool(mask: np.ndarray, steps: int = 1) -> np.ndarray:
    cur = mask
    for _ in range(steps):
        p = np.pad(cur, 1, mode="constant", constant_values=False)
        cur = (
            p[:-2, :-2] | p[:-2, 1:-1] | p[:-2, 2:]
            | p[1:-1, :-2] | p[1:-1, 1:-1] | p[1:-1, 2:]
            | p[2:, :-2] | p[2:, 1:-1] | p[2:, 2:]
        )
    return cur


def chroma_matte_and_defringe(
    img: Image.Image,
    remove_interior_holes: bool = True,
    soft_feather: float = 1.0,
) -> Image.Image:
    """
    Remove solid white/magenta studio background via border flood-fill +
    interior hole punching + edge color decontamination.
    For already-transparent sprites, runs clean halo & fringe decontamination.
    """
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    h, w = arr.shape[:2]
    rgb = arr[:, :, :3].astype(np.float32)
    alpha = arr[:, :, 3].astype(np.float32)

    mode, bg_rgb = _detect_background_mode(arr)

    if mode == "transparent":
        # Clean residual bright white/cream halos on already-transparent sprites
        # (e.g., crimson_brute in legacy minions_atlas.png or pagoda edges)
        lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
        sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)

        # Strip near-invisible haze tails & blurry outer glow clouds (e.g. crimson_brute aura)
        alpha[alpha < 26] = 0.0
        solid_dil2 = _dilate_bool(alpha >= 175, steps=2)
        # Any faint outer halo (>2px away from solid body with alpha < 120) is pure haze/aura bloat
        alpha[(~solid_dil2) & (alpha < 120)] = 0.0
        # Detect faint pale cream/white outer ring pixels (low alpha or near transparent edge)
        trans_dil = _dilate_bool(alpha < 10, steps=2)
        pale_halo = trans_dil & (alpha < 195) & (lum > 215) & (sat < 48)
        alpha[pale_halo] = np.clip((alpha[pale_halo] - 110.0) * 1.4, 0.0, 255.0)
        alpha[alpha < 28] = 0.0

        # Decontaminate semi-transparent edge pixels toward opaque neighbor color
        nbr = _neighbor_opaque_rgb(rgb, alpha, radius=3)
        nbr_lum = 0.299 * nbr[:, :, 0] + 0.587 * nbr[:, :, 1] + 0.114 * nbr[:, :, 2]
        edge = (alpha > 0) & (alpha < 235)
        bright_edge = edge & ((lum > 185) & (lum - nbr_lum > 22))
        if np.any(bright_edge):
            a_norm = np.clip(alpha[bright_edge] / 255.0, 0.12, 0.98)[:, None]
            # Unmix against pure white, then blend smoothly with opaque neighbor
            unmixed = np.clip((rgb[bright_edge] - (1.0 - a_norm) * 255.0) / a_norm, 0.0, 255.0)
            rgb[bright_edge] = 0.45 * unmixed + 0.55 * nbr[bright_edge]

        out = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 255)]).astype(np.uint8)
        out[:, :, 3] = _remove_small_islands(out[:, :, 3], min_pixels=12)
        return Image.fromarray(out, mode="RGBA")

    dist = _color_distance(rgb, bg_rgb)
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)

    if mode == "white":
        flood_mask = (dist < 42.0) | ((dist < 64.0) & (sat < 22.0))
        hard_interior_mask = (dist < 18.0) & (sat < 12.0)
        soft_lo, soft_hi = 18.0, 74.0 * soft_feather
    elif mode == "magenta":
        mag_dom = np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1]
        flood_mask = (dist < 68.0) | ((mag_dom > 72.0) & (dist < 135.0))
        hard_interior_mask = (dist < 42.0) & (mag_dom > 90.0)
        soft_lo, soft_hi = 35.0, 125.0 * soft_feather
    else:
        flood_mask = dist < 38.0
        hard_interior_mask = dist < 16.0
        soft_lo, soft_hi = 16.0, 62.0 * soft_feather

    # 1. Border 8-connected flood-fill (strictly starts from edges -> protects interior whites!)
    is_bg = np.zeros((h, w), dtype=np.bool_)
    q: deque[Tuple[int, int]] = deque()
    for x in range(w):
        if flood_mask[0, x] and not is_bg[0, x]:
            is_bg[0, x] = True
            q.append((0, x))
        if flood_mask[h - 1, x] and not is_bg[h - 1, x]:
            is_bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(1, h - 1):
        if flood_mask[y, 0] and not is_bg[y, 0]:
            is_bg[y, 0] = True
            q.append((y, 0))
        if flood_mask[y, w - 1] and not is_bg[y, w - 1]:
            is_bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny in (cy - 1, cy, cy + 1):
            if ny < 0 or ny >= h:
                continue
            for nx in (cx - 1, cx, cx + 1):
                if nx < 0 or nx >= w:
                    continue
                if not is_bg[ny, nx] and flood_mask[ny, nx]:
                    is_bg[ny, nx] = True
                    q.append((ny, nx))

    # 2. Smart interior trapped-background hole punching (e.g., gaps between legs/coils/arms)
    if remove_interior_holes:
        min_hole_area = max(48, int(h * w * 0.00055))
        cand = hard_interior_mask & (~is_bg)
        visited = np.zeros((h, w), dtype=np.bool_)
        ys, xs = np.where(cand)
        for sy, sx in zip(ys.tolist(), xs.tolist()):
            if visited[sy, sx]:
                continue
            hq = deque([(sy, sx)])
            visited[sy, sx] = True
            comp: List[Tuple[int, int]] = []
            while hq:
                cy, cx = hq.popleft()
                comp.append((cy, cx))
                for ny in (cy - 1, cy, cy + 1):
                    if ny < 0 or ny >= h:
                        continue
                    for nx in (cx - 1, cx, cx + 1):
                        if nx < 0 or nx >= w:
                            continue
                        if not visited[ny, nx] and cand[ny, nx]:
                            visited[ny, nx] = True
                            hq.append((ny, nx))
            if len(comp) >= min_hole_area:
                # Expand slightly into immediate flood_mask rim of that trapped hole
                eq = deque(comp)
                for cy, cx in comp:
                    is_bg[cy, cx] = True
                while eq:
                    cy, cx = eq.popleft()
                    for ny in (cy - 1, cy, cy + 1):
                        if ny < 0 or ny >= h:
                            continue
                        for nx in (cx - 1, cx, cx + 1):
                            if nx < 0 or nx >= w:
                                continue
                            if not is_bg[ny, nx] and flood_mask[ny, nx]:
                                is_bg[ny, nx] = True
                                eq.append((ny, nx))

    # 3. Compute crisp alpha with soft 2px anti-aliased boundary transition
    new_alpha = np.where(is_bg, 0.0, 255.0).astype(np.float32)
    transition = _dilate_bool(is_bg, steps=2) & (~is_bg)

    if mode == "white":
        # Any transition pixel still quite close to white gets soft alpha
        t_mask = transition & (dist < soft_hi) & (sat < 68.0)
    elif mode == "magenta":
        mag_dom = np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1]
        t_mask = transition & ((dist < soft_hi) | (mag_dom > 32.0))
    else:
        t_mask = transition & (dist < soft_hi)

    if np.any(t_mask):
        t_alpha = np.clip((dist[t_mask] - soft_lo) / max(1.0, soft_hi - soft_lo), 0.0, 1.0) * 255.0
        # Slight contrast curve keeps silhouettes punchy against dark courtyard
        t_alpha = np.where(t_alpha < 34.0, 0.0, t_alpha)
        new_alpha[t_mask] = t_alpha

    # Clean a second 1px ring if newly zeroed pixels exposed bright fringe
    outer_ring = _dilate_bool(new_alpha < 24.0, steps=1) & (new_alpha >= 24.0)
    if mode == "white":
        bright_ring = outer_ring & (dist < 56.0) & (sat < 42.0)
        new_alpha[bright_ring] = np.minimum(
            new_alpha[bright_ring],
            np.clip((dist[bright_ring] - 18.0) / 40.0, 0.0, 1.0) * 255.0,
        )

    new_alpha[new_alpha < 30.0] = 0.0

    # 4. Edge Color Decontamination (unmix bg RGB + pull toward opaque interior)
    nbr = _neighbor_opaque_rgb(rgb, new_alpha, radius=3)
    edge_zone = (_dilate_bool(new_alpha < 24.0, steps=2) & (new_alpha > 0.0)) | (
        (new_alpha > 0.0) & (new_alpha < 248.0)
    )
    if np.any(edge_zone):
        a_norm = np.clip(new_alpha[edge_zone] / 255.0, 0.16, 1.0)[:, None]
        # Solve C_obs = a*C_fg + (1-a)*C_bg => C_fg = (C_obs - (1-a)*C_bg) / a
        unmixed = np.clip((rgb[edge_zone] - (1.0 - a_norm) * bg_rgb.reshape(1, 3)) / a_norm, 0.0, 255.0)
        # Blend stronger toward opaque neighbor as alpha gets lower (zero bright rim!)
        nbr_w = np.clip(1.0 - a_norm * 0.85, 0.25, 0.85)
        cleaned = (1.0 - nbr_w) * unmixed + nbr_w * nbr[edge_zone]
        # Extra magenta spill suppression if magenta background
        if mode == "magenta":
            avg_rb = 0.5 * (cleaned[:, 0] + cleaned[:, 2])
            spill = np.maximum(0.0, avg_rb - cleaned[:, 1] - 25.0)
            cleaned[:, 0] = np.clip(cleaned[:, 0] - spill * 0.5, 0.0, 255.0)
            cleaned[:, 2] = np.clip(cleaned[:, 2] - spill * 0.5, 0.0, 255.0)
        rgb[edge_zone] = cleaned

    # Zero out RGB in fully transparent pixels for optimal PNG deflate compression
    rgb[new_alpha <= 0.0] = 0.0

    out_arr = np.dstack([np.clip(rgb, 0, 255), np.clip(new_alpha, 0, 255)]).astype(np.uint8)
    min_island = max(20, int(h * w * 0.00008))
    out_arr[:, :, 3] = _remove_small_islands(out_arr[:, :, 3], min_pixels=min_island)
    out_arr[out_arr[:, :, 3] == 0, :3] = 0
    return Image.fromarray(out_arr, mode="RGBA")


def trim_and_fit(
    img: Image.Image,
    canvas_w: int,
    canvas_h: int,
    pad_px: int,
    align_bottom: bool = False,
    sharpen: bool = False,
) -> Image.Image:
    """Auto-trim transparent margin and center-fit onto target RGBA canvas with crisp Lanczos resampling."""
    rgba = img.convert("RGBA")
    arr = np.array(rgba)
    ys, xs = np.where(arr[:, :, 3] > 20)
    if len(xs) == 0:
        return Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = rgba.crop((x0, y0, x1, y1))

    avail_w = max(1, canvas_w - 2 * pad_px)
    avail_h = max(1, canvas_h - 2 * pad_px)
    cw, ch = cropped.size
    scale = min(avail_w / cw, avail_h / ch)
    new_w = max(1, int(round(cw * scale)))
    new_h = max(1, int(round(ch * scale)))

    # Premultiply alpha before Lanczos resize to prevent dark/bright fringe ringing
    c_arr = np.array(cropped, dtype=np.float32)
    a_f = c_arr[:, :, 3:4] / 255.0
    premul = np.concatenate([c_arr[:, :, :3] * a_f, c_arr[:, :, 3:4]], axis=2)
    premul_img = Image.fromarray(np.clip(premul, 0, 255).astype(np.uint8), mode="RGBA")
    resized_pm = premul_img.resize((new_w, new_h), Image.Resampling.LANCZOS)

    r_arr = np.array(resized_pm, dtype=np.float32)
    ra = r_arr[:, :, 3]
    out_rgb = np.zeros_like(r_arr[:, :, :3])
    nz = ra > 16.0
    out_rgb[nz] = np.clip(r_arr[:, :, :3][nz] * (255.0 / ra[nz, None]), 0.0, 255.0)
    ra[~nz] = 0.0
    resized = Image.fromarray(
        np.dstack([out_rgb, ra]).astype(np.uint8),
        mode="RGBA",
    )

    if sharpen:
        # Subtle unsharp mask on RGB only (preserve crisp alpha!)
        r_rgb = resized.convert("RGB").filter(ImageFilter.UnsharpMask(radius=0.9, percent=55, threshold=4))
        r_a = resized.getchannel("A")
        resized = Image.merge("RGBA", (*r_rgb.split(), r_a))

    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    px = (canvas_w - new_w) // 2
    if align_bottom:
        py = canvas_h - pad_px - new_h
    else:
        py = (canvas_h - new_h) // 2
    canvas.paste(resized, (px, py), resized)
    return canvas


def save_quantized_png(img: Image.Image, dest: Path, colors: int = 256) -> int:
    """
    Save RGBA image as 256-color FASTOCTREE palette PNG with snapped tRNS alpha
    so solid body stays alpha=255 and transparent areas are cleanly 0.
    Returns written byte size.
    """
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    # Clean near-zero & near-opaque alpha before quantization so palette clusters cleanly
    a = arr[:, :, 3]
    a[a <= 18] = 0
    a[a >= 244] = 255
    arr[a == 0, :3] = 0
    clean_rgba = Image.fromarray(arr, mode="RGBA")

    quant = clean_rgba.quantize(
        colors=colors,
        method=Image.Quantize.FASTOCTREE,
        dither=Image.Dither.NONE,
    )

    # Snap quantized palette tRNS alpha values (>=244 -> 255, <=18 -> 0)
    trns = quant.info.get("transparency")
    save_kwargs: dict = {"format": "PNG", "optimize": True, "compress_level": 9}
    if isinstance(trns, (bytes, bytearray)):
        tb = bytearray(trns)
        for i, val in enumerate(tb):
            if val >= 244:
                tb[i] = 255
            elif val <= 18:
                tb[i] = 0
        save_kwargs["transparency"] = bytes(tb)
    elif isinstance(trns, int):
        save_kwargs["transparency"] = trns

    dest.parent.mkdir(parents=True, exist_ok=True)
    quant.save(dest, **save_kwargs)
    return dest.stat().st_size


def find_raw_asset(raw_dir: Path, asset_id: str) -> Optional[Path]:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        cand = raw_dir / f"{asset_id}{ext}"
        if cand.exists():
            return cand
    # Fuzzy prefix match (e.g., minion_fei_yi_v2_1797189012715.jpg) — prefer explicit _vN / newest mtime
    cands = [
        p for p in raw_dir.glob(f"{asset_id}*")
        if p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")
    ]
    if not cands:
        return None
    cands.sort(key=lambda p: ("_v" in p.stem.lower(), p.stat().st_mtime, p.name), reverse=True)
    return cands[0]


def extract_row0_minions(atlas_path: Path) -> List[Image.Image]:
    """
    Extract the 4 existing Row 0 minions from either:
      - legacy 512×512 (2×2) minions_atlas.png:
          TL=(0,0) crimson_imp, TR=(256,0) shadow_runner,
          BL=(0,256) venom_crawler, BR=(256,256) crimson_brute
      - existing 1024×512 (4×2) minions_atlas.png:
          Row 0 cols 0..3
    """
    im = Image.open(atlas_path).convert("RGBA")
    w, h = im.size
    if w == 512 and h == 512:
        boxes = [
            (0, 0, 256, 256),      # col 0: crimson_imp
            (256, 0, 512, 256),    # col 1: shadow_runner
            (0, 256, 256, 512),    # col 2: venom_crawler
            (256, 256, 512, 512),  # col 3: crimson_brute
        ]
    elif w == 1024 and h == 512:
        boxes = [(c * 256, 0, (c + 1) * 256, 256) for c in range(4)]
    else:
        raise ValueError(f"Unsupported existing minions_atlas.png dimensions: {w}x{h}")

    cells: List[Image.Image] = []
    for box in boxes:
        cell = im.crop(box)
        cleaned = chroma_matte_and_defringe(cell, remove_interior_holes=False)
        fitted = trim_and_fit(
            cleaned,
            ATLAS_CELL_SIZE,
            ATLAS_CELL_SIZE,
            pad_px=ATLAS_CELL_MARGIN,
            align_bottom=False,
            sharpen=True,
        )
        cells.append(fitted)
    return cells


def build_4x2_minion_atlas(
    raw_dir: Path,
    atlas_path: Path,
    colors: int = 256,
) -> Tuple[int, int, List[str]]:
    """Build 1024×512 4×2 minions_atlas.png (Row 0 existing + Row 1 new Shan Hai Jing minions)."""
    before_bytes = atlas_path.stat().st_size if atlas_path.exists() else 0
    row0_cells = extract_row0_minions(atlas_path)

    row1_cells: List[Image.Image] = []
    processed: List[str] = []
    for mid in ROW1_MINION_IDS:
        raw_p = find_raw_asset(raw_dir, mid)
        if raw_p is None:
            raise FileNotFoundError(f"Missing raw minion sprite for {mid} in {raw_dir}")
        raw_img = Image.open(raw_p)
        matted = chroma_matte_and_defringe(raw_img, remove_interior_holes=True)
        fitted = trim_and_fit(
            matted,
            ATLAS_CELL_SIZE,
            ATLAS_CELL_SIZE,
            pad_px=ATLAS_CELL_MARGIN,
            align_bottom=False,
            sharpen=True,
        )
        row1_cells.append(fitted)
        processed.append(f"{mid} <- {raw_p.name}")

    atlas = Image.new("RGBA", (ATLAS_WIDTH, ATLAS_HEIGHT), (0, 0, 0, 0))
    for col, cell in enumerate(row0_cells):
        atlas.paste(cell, (col * ATLAS_CELL_SIZE, 0), cell)
    for col, cell in enumerate(row1_cells):
        atlas.paste(cell, (col * ATLAS_CELL_SIZE, ATLAS_CELL_SIZE), cell)

    after_bytes = save_quantized_png(atlas, atlas_path, colors=colors)
    # If atlas exceeds 125 KB target, gracefully retry with 224/192 colors (still rich & sharp)
    for fallback_colors in (224, 192, 160):
        if after_bytes <= 125 * 1024:
            break
        after_bytes = save_quantized_png(atlas, atlas_path, colors=fallback_colors)
    return before_bytes, after_bytes, processed


def build_new_bosses(raw_dir: Path, sprites_dir: Path) -> List[Tuple[str, int, int]]:
    """Process all 4 new Shan Hai Jing boss sprites to 384×384 quantized PNGs."""
    pad_px = int(round(BOSS_CANVAS_SIZE * BOSS_PADDING_RATIO))
    report: List[Tuple[str, int, int]] = []
    for bid in NEW_BOSS_IDS:
        raw_p = find_raw_asset(raw_dir, bid)
        if raw_p is None:
            raise FileNotFoundError(f"Missing raw boss sprite for {bid} in {raw_dir}")
        raw_bytes = raw_p.stat().st_size
        raw_img = Image.open(raw_p)
        matted = chroma_matte_and_defringe(raw_img, remove_interior_holes=True)
        fitted = trim_and_fit(
            matted,
            BOSS_CANVAS_SIZE,
            BOSS_CANVAS_SIZE,
            pad_px=pad_px,
            align_bottom=False,
            sharpen=False,
        )
        dest = sprites_dir / f"{bid}.png"
        out_bytes = save_quantized_png(fitted, dest, colors=256)
        # Keep within ~42 KB budget cleanly without banding
        for fallback_colors in (224, 192, 160):
            if out_bytes <= 42 * 1024:
                break
            out_bytes = save_quantized_png(fitted, dest, colors=fallback_colors)
        report.append((f"{bid}.png", raw_bytes, out_bytes))
    return report


def optimize_existing_sprites(sprites_dir: Path) -> List[Tuple[str, int, int]]:
    """Clean halos and quantize oversized existing sprites without losing sharpness."""
    report: List[Tuple[str, int, int]] = []
    for fname, (size, pad_ratio, do_sharpen) in EXISTING_STANDALONE_SPECS.items():
        path = sprites_dir / fname
        if not path.exists():
            continue
        before = path.stat().st_size
        orig = Image.open(path)
        cleaned = chroma_matte_and_defringe(orig, remove_interior_holes=False)
        pad_px = int(round(size * pad_ratio))
        fitted = trim_and_fit(cleaned, size, size, pad_px=pad_px, align_bottom=False, sharpen=do_sharpen)

        tmp = path.with_suffix(".opt.tmp.png")
        after = save_quantized_png(fitted, tmp, colors=256)
        # Apply if it saved space OR fixed raw unquantized RGBA (like tower_thunder_pagoda)
        if after < before or orig.mode == "RGBA":
            tmp.replace(path)
            report.append((fname, before, after))
        else:
            tmp.unlink(missing_ok=True)
            report.append((fname, before, before))
    return report


def render_dark_verification_sheet(sprites_dir: Path, out_path: Path) -> None:
    """
    Composite the 4 new bosses + 4×2 minions_atlas + tower onto a dark Guochao courtyard
    backdrop (#0f172a) so any white/magenta fringe halo jumps out immediately on visual QA.
    """
    bg = (15, 23, 42, 255)
    sheet = Image.new("RGBA", (1536, 940), bg)

    # Top row: 4 new bosses (384×384 each)
    for i, bid in enumerate(NEW_BOSS_IDS):
        p = sprites_dir / f"{bid}.png"
        if p.exists():
            im = Image.open(p).convert("RGBA")
            sheet.alpha_composite(im, (i * 384, 0))

    # Bottom-left: 4×2 minions_atlas (1024×512)
    atlas_p = sprites_dir / "minions_atlas.png"
    if atlas_p.exists():
        atlas = Image.open(atlas_p).convert("RGBA")
        sheet.alpha_composite(atlas, (0, 404))

    # Bottom-right: tower_thunder_pagoda + boss_flame_lord (256×256 previews)
    for idx, fname in enumerate(["tower_thunder_pagoda.png", "boss_flame_lord.png"]):
        p = sprites_dir / fname
        if p.exists():
            im = Image.open(p).convert("RGBA").resize((240, 240), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im, (1040 + idx * 248, 420))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, format="PNG", optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Optimize 《万法归宗》 HD-2D sprites & 4×2 minion atlas")
    parser.add_argument("--raw-dir", type=Path, default=None, help="Directory containing the 8 raw generated PNG sprites")
    parser.add_argument("--sprites-dir", type=Path, default=SPRITES_DIR, help="Output sprites directory")
    parser.add_argument("--optimize-existing", action="store_true", help="Optimize oversized existing standalone sprites")
    parser.add_argument("--skip-bosses", action="store_true", help="Skip generating the 4 new boss PNGs")
    parser.add_argument("--skip-atlas", action="store_true", help="Skip repacking 4×2 minions_atlas.png")
    parser.add_argument("--preview-dark", type=Path, default=None, help="Write dark-backdrop QA sheet PNG")
    args = parser.parse_args()

    sprites_dir: Path = args.sprites_dir.resolve()

    if args.optimize_existing:
        print("=== Optimizing Existing Standalone Sprites ===")
        rep = optimize_existing_sprites(sprites_dir)
        tot_b = sum(b for _, b, _ in rep)
        tot_a = sum(a for _, _, a in rep)
        for name, b, a in rep:
            delta = (a - b) / 1024.0
            print(f"  {name:30s} {b/1024:6.1f} KB -> {a/1024:6.1f} KB ({delta:+6.1f} KB)")
        print(f"  TOTAL existing standalone:     {tot_b/1024:6.1f} KB -> {tot_a/1024:6.1f} KB ({(tot_a-tot_b)/1024:+6.1f} KB)")

    if args.raw_dir is not None:
        raw_dir = args.raw_dir.resolve()
        if not args.skip_bosses:
            print("\n=== Processing 4 New 《山海经》 Mythic Bosses (384×384) ===")
            boss_rep = build_new_bosses(raw_dir, sprites_dir)
            for name, rb, ob in boss_rep:
                print(f"  {name:30s} raw {rb/1024:7.1f} KB -> {ob/1024:6.1f} KB")

        if not args.skip_atlas:
            print("\n=== Repacking 4×2 Minions Atlas (1024×512) ===")
            b_bytes, a_bytes, row1_info = build_4x2_minion_atlas(raw_dir, sprites_dir / "minions_atlas.png")
            for info in row1_info:
                print(f"  Row1: {info}")
            print(f"  minions_atlas.png              {b_bytes/1024:6.1f} KB (2x2) -> {a_bytes/1024:6.1f} KB (4x2 1024x512)")

    if args.preview_dark is not None:
        render_dark_verification_sheet(sprites_dir, args.preview_dark)
        print(f"\nDark-backdrop QA sheet saved to: {args.preview_dark}")


if __name__ == "__main__":
    main()
