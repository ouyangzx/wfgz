#!/usr/bin/env python3
"""
Wave 1 AI Visual Asset Baker for 《万法归宗》
Bakes Nano Banana generated master plates into production-ready mini-game assets:
  - public/assets/vfx/env_horizon_ink_vista.jpg      (1024x512 JPG)
  - public/assets/vfx/env_ink_cloud_sea.webp         (512x512 RGBA WebP seamless tile)
  - public/assets/vfx/vfx_flipbook_thunder_void.webp (512x512 RGBA WebP 4x4)
  - public/assets/vfx/vfx_flipbook_venom_wood.webp   (512x512 RGBA WebP 4x4)
  - public/assets/sprites/towers_atlas.png           (512x512 2x2 FASTOCTREE 256-color PNG)
  - public/assets/sprites/beasts_atlas.png           (1024x512 4x2 FASTOCTREE 256-color PNG)
  - public/assets/sprites/share_scroll_bg_5x4.jpg    (500x400 JPG for WeChat iOS 5:4 share)
Also generates a dark #0f172a QA contact sheet for visual verification.
"""

from __future__ import annotations

import argparse
from collections import deque
import os
from pathlib import Path
import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(os.environ.get("WANFA_PLATES_DIR", str(REPO_ROOT / "scripts" / "source_plates")))
VFX_DIR = REPO_ROOT / "public" / "assets" / "vfx"
SPRITES_DIR = REPO_ROOT / "public" / "assets" / "sprites"
QA_DIR = REPO_ROOT / "scripts" / "qa_output"


def find_latest(prefix: str) -> Path:
    matches = sorted(ARTIFACT_DIR.glob(f"{prefix}*"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not matches:
        raise FileNotFoundError(f"Missing generated plate matching {prefix}* in {ARTIFACT_DIR}")
    return matches[0]


def key_magenta_and_defringe(img_rgb: Image.Image) -> Image.Image:
    """Border flood-fill magenta chroma-key + interior hole cutout + spill decontamination."""
    arr = np.asarray(img_rgb.convert("RGBA"), dtype=np.uint8).copy()
    h, w = arr.shape[:2]
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)

    # Distance to magenta (#FF00FF) & chroma magenta score
    magenta_score = np.minimum(r, b) - g
    dist_mag = np.sqrt((r - 255.0) ** 2 + (g - 0.0) ** 2 + (b - 255.0) ** 2)
    is_bg_cand = (dist_mag < 118.0) | ((magenta_score > 78.0) & (g < 145.0) & (r > 135.0) & (b > 135.0))

    # Flood-fill from all 4 borders
    bg = np.zeros((h, w), dtype=np.bool_)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_cand[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_cand[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and is_bg_cand[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    # Also cut out pure interior magenta holes (e.g., between legs/wings)
    strict_mag = (dist_mag < 72.0) | ((magenta_score > 115.0) & (g < 85.0))
    bg |= strict_mag

    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

    # Soft feather 1-2px magenta fringe pixels touching bg
    bg_pad = np.pad(bg, 2, mode="edge")
    near_bg = (
        bg_pad[1:-3, 2:-2]
        | bg_pad[3:-1, 2:-2]
        | bg_pad[2:-2, 1:-3]
        | bg_pad[2:-2, 3:-1]
        | bg_pad[0:-4, 2:-2]
        | bg_pad[4:, 2:-2]
        | bg_pad[2:-2, 0:-4]
        | bg_pad[2:-2, 4:]
    )
    fringe = (~bg) & near_bg & (magenta_score > 26.0)
    # Remove magenta spill on edge pixels by pulling R & B toward neutral/green
    spill_amt = np.clip((magenta_score - 12.0) / 140.0, 0.0, 1.0)
    defringe_mask = (~bg) & (near_bg | (magenta_score > 58.0))
    r_clean = np.where(defringe_mask, r - spill_amt * (r - g) * 0.72, r)
    b_clean = np.where(defringe_mask, b - spill_amt * (b - g) * 0.72, b)
    alpha = np.where(fringe & (magenta_score > 65.0), alpha * 0.25, alpha)

    # Snap alpha cleanly for crisp 256-color tRNS
    alpha = np.where(alpha < 30, 0, np.where(alpha > 220, 255, alpha)).astype(np.uint8)
    out = np.stack(
        [
            np.clip(r_clean, 0, 255).astype(np.uint8),
            np.clip(g, 0, 255).astype(np.uint8),
            np.clip(b_clean, 0, 255).astype(np.uint8),
            alpha,
        ],
        axis=-1,
    )
    return Image.fromarray(out, mode="RGBA")


def trim_and_fit_cell(rgba: Image.Image, cell_size: int = 256, margin: int = 12) -> Image.Image:
    arr = np.asarray(rgba)
    ys, xs = np.where(arr[:, :, 3] > 28)
    if len(xs) == 0 or len(ys) == 0:
        return Image.new("RGBA", (cell_size, cell_size), (0, 0, 0, 0))
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = rgba.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    usable = cell_size - margin * 2
    scale = min(usable / max(1, cw), usable / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    cell = Image.new("RGBA", (cell_size, cell_size), (0, 0, 0, 0))
    ox = (cell_size - nw) // 2
    oy = (cell_size - nh) // 2
    cell.paste(resized, (ox, oy), resized)
    return cell


def save_quantized_png(rgba: Image.Image, out_path: Path) -> int:
    # Snap semi-transparent border pixels cleanly before FASTOCTREE quantization
    arr = np.asarray(rgba, dtype=np.uint8).copy()
    a = arr[:, :, 3]
    arr[:, :, 3] = np.where(a <= 20, 0, np.where(a >= 238, 255, a))
    clean = Image.fromarray(arr, mode="RGBA")
    quant = clean.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    quant.save(out_path, format="PNG", optimize=True)
    return out_path.stat().st_size


def bake_black_to_alpha_webp(src_path: Path, out_path: Path, size: int = 512, seamless: bool = False, quality: int = 80) -> int:
    img = Image.open(src_path).convert("RGB")
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.float32) / 255.0

    if seamless:
        h, w, _ = arr.shape
        shifted = np.roll(np.roll(arr, h // 2, axis=0), w // 2, axis=1)
        y = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
        x = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
        def axis_w(c: np.ndarray) -> np.ndarray:
            t = np.clip((1.0 - np.abs(c)) / 0.28, 0.0, 1.0)
            return t * t * (3.0 - 2.0 * t)
        m = (axis_w(x) * axis_w(y))[..., None]
        arr = np.clip(arr * m + shifted * (1.0 - m), 0.0, 1.0)

    # Smooth luma-based alpha extraction for pure-black additive/alpha VFX plates
    peak = np.max(arr, axis=2)
    luma = arr[:, :, 0] * 0.299 + arr[:, :, 1] * 0.587 + arr[:, :, 2] * 0.114
    energy = np.maximum(peak, luma * 1.1)
    alpha = np.clip((energy - 0.045) / 0.34, 0.0, 1.0)
    alpha = alpha * alpha * (3.0 - 2.0 * alpha)

    # Un-premultiply mildly so additive bright cores stay vivid
    rgb = np.clip(arr / np.maximum(0.18, alpha[..., None]), 0.0, 1.0)
    rgba = np.concatenate([rgb, alpha[..., None]], axis=2)
    u8 = np.clip(rgba * 255.0, 0, 255).astype(np.uint8)
    Image.fromarray(u8, mode="RGBA").save(out_path, format="WEBP", quality=quality, method=4)
    return out_path.stat().st_size


def center_crop_aspect(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    w, h = img.size
    target_ratio = target_w / target_h
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        nw = int(round(h * target_ratio))
        x0 = (w - nw) // 2
        img = img.crop((x0, 0, x0 + nw, h))
    else:
        nh = int(round(w / target_ratio))
        y0 = (h - nh) // 2
        img = img.crop((0, y0, w, y0 + nh))
    return img.resize((target_w, target_h), Image.Resampling.LANCZOS)


def main() -> None:
    print("=== Baking Wave 1 AI Visual Assets ===")

    # 1. Horizon Ink Vista (1024x512 JPG)
    horizon_src = find_latest("xianxia_horizon_backdrop")
    hor = center_crop_aspect(Image.open(horizon_src).convert("RGB"), 1024, 512)
    hor_arr = np.asarray(hor, dtype=np.float32) / 255.0
    # Smooth bottom 16% fade into deep abyssal courtyard ink (#07161B)
    fade_rows = int(512 * 0.16)
    t = np.linspace(0.0, 1.0, fade_rows, dtype=np.float32)[:, None, None]
    t = t * t * (3.0 - 2.0 * t)
    ink_rgb = np.array([7 / 255.0, 22 / 255.0, 27 / 255.0], dtype=np.float32).reshape(1, 1, 3)
    hor_arr[512 - fade_rows :, :, :] = hor_arr[512 - fade_rows :, :, :] * (1.0 - t) + ink_rgb * t
    hor_out = VFX_DIR / "env_horizon_ink_vista.jpg"
    Image.fromarray(np.clip(hor_arr * 255.0, 0, 255).astype(np.uint8)).save(
        hor_out, format="JPEG", quality=82, optimize=True
    )
    print(f"  [OK] {hor_out.name}: {hor_out.stat().st_size / 1024:.1f} KB")

    # 2. Ink Cloud Sea (512x512 RGBA WebP seamless tile)
    cloud_src = find_latest("guochao_ink_cloud_sea_tile")
    cloud_out = VFX_DIR / "env_ink_cloud_sea.webp"
    sz = bake_black_to_alpha_webp(cloud_src, cloud_out, size=512, seamless=True, quality=78)
    print(f"  [OK] {cloud_out.name}: {sz / 1024:.1f} KB")

    # 3. Thunder-Void & Venom-Wood 4x4 Flipbooks (512x512 RGBA WebP)
    tv_src = find_latest("vfx_thunder_void_flipbook_clean")
    tv_out = VFX_DIR / "vfx_flipbook_thunder_void.webp"
    sz = bake_black_to_alpha_webp(tv_src, tv_out, size=512, seamless=False, quality=80)
    print(f"  [OK] {tv_out.name}: {sz / 1024:.1f} KB")

    vw_src = find_latest("emerald_lotus_burst_4x4")
    vw_out = VFX_DIR / "vfx_flipbook_venom_wood.webp"
    sz = bake_black_to_alpha_webp(vw_src, vw_out, size=512, seamless=False, quality=80)
    print(f"  [OK] {vw_out.name}: {sz / 1024:.1f} KB")

    # 4. 4 Spirit Towers 2x2 Atlas (512x512 FASTOCTREE PNG)
    towers_src = Image.open(find_latest("xianxia_spirit_towers_sheet")).convert("RGB")
    tw, th = towers_src.size
    col_w = tw // 3
    # Reuse existing crisp thunder_pagoda in (0,0); slice 3 new towers into (1,0), (0,1), (1,1)
    t_thunder = trim_and_fit_cell(Image.open(SPRITES_DIR / "tower_thunder_pagoda.png").convert("RGBA"), 256, 10)
    t_frost = trim_and_fit_cell(key_magenta_and_defringe(towers_src.crop((0, 0, col_w, th))), 256, 10)
    t_sword = trim_and_fit_cell(key_magenta_and_defringe(towers_src.crop((col_w, 0, col_w * 2, th))), 256, 10)
    t_prism = trim_and_fit_cell(key_magenta_and_defringe(towers_src.crop((col_w * 2, 0, tw, th))), 256, 10)

    towers_atlas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    towers_atlas.paste(t_thunder, (0, 0), t_thunder)
    towers_atlas.paste(t_frost, (256, 0), t_frost)
    towers_atlas.paste(t_sword, (0, 256), t_sword)
    towers_atlas.paste(t_prism, (256, 256), t_prism)
    towers_out = SPRITES_DIR / "towers_atlas.png"
    sz = save_quantized_png(towers_atlas, towers_out)
    print(f"  [OK] {towers_out.name}: {sz / 1024:.1f} KB")

    # 5. 8 Guardian Spirit Beasts 4x2 Atlas (1024x512 FASTOCTREE PNG -> placed in subpackages/meta_art!)
    sheet_a = Image.open(find_latest("xianxia_spirit_beasts_2x2")).convert("RGB")
    sheet_b = Image.open(find_latest("guochao_guardian_beasts_sheet")).convert("RGB")

    def slice_2x2(im: Image.Image) -> list[Image.Image]:
        w, h = im.size
        hw, hh = w // 2, h // 2
        quads = [
            im.crop((0, 0, hw, hh)),
            im.crop((hw, 0, w, hh)),
            im.crop((0, hh, hw, h)),
            im.crop((hw, hh, w, h)),
        ]
        return [trim_and_fit_cell(key_magenta_and_defringe(q), 256, 12) for q in quads]

    row0 = slice_2x2(sheet_a)  # ice_tiger, thunder_roc, flame_phoenix, wood_tortoise
    row1 = slice_2x2(sheet_b)  # gold_qilin, void_kunpeng, earth_xuanwu, azure_dragon

    beasts_atlas = Image.new("RGBA", (1024, 512), (0, 0, 0, 0))
    for col, cell in enumerate(row0):
        beasts_atlas.paste(cell, (col * 256, 0), cell)
    for col, cell in enumerate(row1):
        beasts_atlas.paste(cell, (col * 256, 256), cell)
    beasts_out = SPRITES_DIR / "beasts_atlas.png"
    sz = save_quantized_png(beasts_atlas, beasts_out)
    print(f"  [OK] {beasts_out.name}: {sz / 1024:.1f} KB")

    # 6. WeChat iOS 5:4 Share Scroll Background (500x400 JPG)
    share_src = Image.open(find_latest("xianxia_share_card_bg")).convert("RGB")
    share_5x4 = center_crop_aspect(share_src, 500, 400)
    share_out = SPRITES_DIR / "share_scroll_bg_5x4.jpg"
    share_5x4.save(share_out, format="JPEG", quality=82, optimize=True)
    print(f"  [OK] {share_out.name}: {share_out.stat().st_size / 1024:.1f} KB")

    # 7. Visual QA Contact Sheet on dark #0f172a courtyard background!
    qa = Image.new("RGB", (1536, 1024), (15, 23, 42))
    qa.paste(beasts_atlas, (0, 0), beasts_atlas)
    qa.paste(towers_atlas, (1024, 0), towers_atlas)
    qa.paste(hor.resize((768, 384), Image.Resampling.LANCZOS), (0, 560))
    qa.paste(share_5x4.resize((480, 384), Image.Resampling.LANCZOS), (790, 560))
    tv_preview = Image.open(tv_out).resize((240, 240), Image.Resampling.LANCZOS)
    vw_preview = Image.open(vw_out).resize((240, 240), Image.Resampling.LANCZOS)
    qa.paste(tv_preview, (1285, 520), tv_preview)
    qa.paste(vw_preview, (1285, 770), vw_preview)
    qa_path = QA_DIR / "wave1_assets_dark_qa.png"
    qa.save(qa_path, format="PNG")
    print(f"  [QA] Contact sheet written to {qa_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Bake Wave 1 AI visual assets.")
    parser.add_argument("--src-dir", type=Path, default=None, help="Source plates directory")
    parser.add_argument("--qa-dir", type=Path, default=None, help="QA contact sheet output directory")
    args = parser.parse_args()
    if args.src_dir:
        ARTIFACT_DIR = args.src_dir
    if args.qa_dir:
        QA_DIR = args.qa_dir
    VFX_DIR.mkdir(parents=True, exist_ok=True)
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)
    main()
