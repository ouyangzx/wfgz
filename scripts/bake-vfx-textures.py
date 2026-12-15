#!/usr/bin/env python3
"""
Production PBR & VFX Texture Baker for 《万法归宗》
Converts Nano Banana AI-painted 1024px Guochao Xianxia master plates into
mini-game-optimized 512px Albedo, Tangent-Space Normal, Roughness, Emissive,
and clean Alpha-Matted VFX maps in `public/assets/vfx/`.
"""

import argparse
import os
from pathlib import Path
import sys
import cv2
import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(os.environ.get("WANFA_PLATES_DIR", str(REPO_ROOT / "scripts" / "source_plates")))
OUT_DIR = REPO_ROOT / "public" / "assets" / "vfx"


def find_latest_plate(prefix: str) -> Path:
    matches = sorted(ARTIFACT_DIR.glob(f"{prefix}*.jpg"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not matches:
        matches = sorted(ARTIFACT_DIR.glob(f"{prefix}*.png"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not matches:
        raise FileNotFoundError(f"No master plate matching {prefix}* in {ARTIFACT_DIR}")
    return matches[0]


def load_rgb(prefix: str, size: int = 512) -> np.ndarray:
    path = find_latest_plate(prefix)
    print(f"  <- loading {path.name}")
    img = Image.open(path).convert("RGB")
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    return np.asarray(img, dtype=np.float32) / 255.0


def make_seamless_tile(img: np.ndarray, blend_width: float = 0.14) -> np.ndarray:
    """
    Removes edge discontinuities for seamless UV tiling using a half-shifted
    smooth cosine blend (no mirror symmetry artifacts!).
    """
    h, w, _ = img.shape
    shifted = np.roll(np.roll(img, h // 2, axis=0), w // 2, axis=1)

    y = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    x = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]

    # Smooth diamond/box interior weight: 1 inside core, smoothly 0 near outer border
    def axis_weight(coord: np.ndarray) -> np.ndarray:
        dist_edge = 1.0 - np.abs(coord)
        t = np.clip(dist_edge / max(0.01, blend_width * 2.0), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    mask = (axis_weight(x) * axis_weight(y))[..., None]
    blended = img * mask + shifted * (1.0 - mask)
    return np.clip(blended, 0.0, 1.0)


def bake_normal_map(
    height: np.ndarray,
    strength: float = 3.2,
    invert_y: bool = False,
) -> np.ndarray:
    """
    Multi-scale Scharr gradient Tangent-Space Normal Map (Three.js OpenGL +Y convention).
    Combines fine surface relief + medium bevels + macro form.
    """
    # Periodic padding so gradients across tile seams stay 100% seamless!
    pad = 16
    hp = np.pad(height.astype(np.float32), pad, mode="wrap")

    h_fine = cv2.GaussianBlur(hp, (0, 0), 0.65)
    h_med = cv2.GaussianBlur(hp, (0, 0), 1.9)
    h_macro = cv2.GaussianBlur(hp, (0, 0), 4.2)

    gx = (
        cv2.Scharr(h_fine, cv2.CV_32F, 1, 0) * 0.45
        + cv2.Scharr(h_med, cv2.CV_32F, 1, 0) * 0.38
        + cv2.Scharr(h_macro, cv2.CV_32F, 1, 0) * 0.17
    ) / 32.0
    gy = (
        cv2.Scharr(h_fine, cv2.CV_32F, 0, 1) * 0.45
        + cv2.Scharr(h_med, cv2.CV_32F, 0, 1) * 0.38
        + cv2.Scharr(h_macro, cv2.CV_32F, 0, 1) * 0.17
    ) / 32.0

    gx = gx[pad:-pad, pad:-pad] * strength
    gy = gy[pad:-pad, pad:-pad] * strength

    nx = -gx
    ny = gy if not invert_y else -gy
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= norm
    ny /= norm
    nz /= norm

    normal_rgb = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)
    return np.clip(normal_rgb * 255.0, 0, 255).astype(np.uint8)


def save_jpg(arr_01: np.ndarray, path: Path, quality: int = 86) -> None:
    u8 = np.clip(arr_01 * 255.0, 0, 255).astype(np.uint8) if arr_01.dtype != np.uint8 else arr_01
    Image.fromarray(u8).save(path, format="JPEG", quality=quality, optimize=True)


def save_webp(arr: np.ndarray, path: Path, quality: int = 88) -> None:
    u8 = np.clip(arr * 255.0, 0, 255).astype(np.uint8) if arr.dtype != np.uint8 else arr
    Image.fromarray(u8).save(path, format="WEBP", quality=quality, method=4)


def radial_mask(size: int, inner: float = 0.42, outer: float = 0.495) -> np.ndarray:
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    cx = (size - 1) * 0.5
    r = np.hypot(x - cx, y - cx) / size
    t = np.clip((outer - r) / max(1e-4, outer - inner), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def bake_bronze() -> None:
    rgb = load_rgb("raw_bronze_yunlei", 512)
    rgb = make_seamless_tile(rgb, 0.045)

    # Luminance height field with local contrast enhancement for sharp Yunlei grooves
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    # Gold inlay channel detection (warm saturated gold grooves!)
    gold_score = np.clip((rgb[..., 0] - rgb[..., 2] * 1.12) * 2.4, 0.0, 1.0) * np.clip((lum - 0.24) * 2.6, 0.0, 1.0)
    emissive = np.clip(rgb * (gold_score[..., None] ** 1.25) * 1.75, 0.0, 1.0)

    # Height: carved relief ridges raised, recessed grooves carved deep
    height = np.clip(lum + gold_score * 0.18, 0.0, 1.0)
    normal_u8 = bake_normal_map(height, strength=4.6)

    # Roughness: polished raised edges/gold smooth (0.18), recessed tarnished patina rough (0.76)
    rough = np.clip(0.76 - lum * 0.52 - gold_score * 0.18, 0.14, 0.84)
    rough_rgb = np.repeat(rough[..., None], 3, axis=-1)

    save_jpg(rgb, OUT_DIR / "mat_bronze_albedo.jpg", quality=88)
    save_webp(normal_u8, OUT_DIR / "mat_bronze_normal.webp", quality=92)
    save_jpg(rough_rgb, OUT_DIR / "mat_bronze_roughness.jpg", quality=84)
    save_jpg(emissive, OUT_DIR / "mat_bronze_emissive.jpg", quality=84)


def bake_dragon_scales() -> None:
    rgb = load_rgb("raw_dragon_scales", 512)
    # Already tightly periodic rows; keep 100% razor-sharp scale rims with minimal 2.5% border seam blend
    rgb = make_seamless_tile(rgb, 0.025)

    lum = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    height = np.clip((lum - 0.06) / 0.88, 0.0, 1.0)
    normal_u8 = bake_normal_map(height, strength=5.0)

    # Crystal scales: glossy beveled scale faces (0.12), frosted dark recesses (0.58)
    rough = np.clip(0.60 - (height ** 0.85) * 0.48, 0.10, 0.66)
    rough_rgb = np.repeat(rough[..., None], 3, axis=-1)

    # Glowing icy veins along brightest crystalline scale ridges
    ridge_glow = np.clip((height - 0.54) * 2.2, 0.0, 1.0) ** 1.5
    emissive = np.clip(rgb * ridge_glow[..., None] * 0.95, 0.0, 1.0)

    save_jpg(rgb, OUT_DIR / "mat_dragon_albedo.jpg", quality=88)
    save_webp(normal_u8, OUT_DIR / "mat_dragon_normal.webp", quality=92)
    save_jpg(rough_rgb, OUT_DIR / "mat_dragon_roughness.jpg", quality=84)
    save_jpg(emissive, OUT_DIR / "mat_dragon_emissive.jpg", quality=82)


def bake_courtyard_stone() -> None:
    rgb = load_rgb("raw_courtyard_stone", 512)
    rgb = make_seamless_tile(rgb, 0.035)

    # Keep courtyard stone calm & dark so combat VFX maintain top visual readability!
    rgb_calm = np.clip(rgb * 0.82, 0.0, 1.0)
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    normal_u8 = bake_normal_map(lum, strength=4.2)

    # Slightly damp worn slab tops (0.52) vs rough dusty mortar joints (0.94)
    rough = np.clip(0.95 - lum * 0.48, 0.44, 0.96)
    rough_rgb = np.repeat(rough[..., None], 3, axis=-1)

    save_jpg(rgb_calm, OUT_DIR / "mat_floor_albedo.jpg", quality=86)
    save_webp(normal_u8, OUT_DIR / "mat_floor_normal.webp", quality=90)
    save_jpg(rough_rgb, OUT_DIR / "mat_floor_roughness.jpg", quality=82)


def bake_daoist_seal() -> None:
    rgb = load_rgb("raw_daoist_seal", 512)
    rm = radial_mask(512, inner=0.45, outer=0.495)
    max_ch = np.max(rgb, axis=-1)
    # Remove pitch-black background cleanly while preserving golden glow halo
    alpha = np.clip((max_ch - 0.04) / 0.52, 0.0, 1.0) ** 0.82 * rm
    rgb_clean = np.clip(rgb / np.maximum(0.26, alpha[..., None]), 0.0, 1.0) * (alpha > 0.015)[..., None]
    rgba = np.concatenate(
        [
            np.clip(rgb_clean * 255.0, 0, 255).astype(np.uint8),
            np.clip(alpha * 255.0, 0, 255).astype(np.uint8)[..., None],
        ],
        axis=-1,
    )
    save_webp(rgba, OUT_DIR / "vfx_daoist_seal.webp", quality=92)


def bake_ink_ribbon() -> None:
    # Flip horizontally so u=0 is frayed calligraphy tail & u=1 is blazing leading sword-qi head!
    rgb = np.fliplr(load_rgb("raw_ink_ribbon", 512))
    h, w, _ = rgb.shape
    # Vertical soft feather so top & bottom edges never show a hard rectangular line
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    v_fade = np.clip(np.minimum(y, 1.0 - y) / 0.09, 0.0, 1.0)
    v_fade = v_fade * v_fade * (3.0 - 2.0 * v_fade)

    max_ch = np.max(rgb, axis=-1)
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    alpha = np.clip((max_ch - 0.03) / 0.50, 0.0, 1.0) ** 0.78 * v_fade
    rgba = np.concatenate(
        [
            np.clip(rgb * 255.0, 0, 255).astype(np.uint8),
            np.clip(alpha * 255.0, 0, 255).astype(np.uint8)[..., None],
        ],
        axis=-1,
    )
    save_webp(rgba, OUT_DIR / "vfx_ink_ribbon.webp", quality=90)

    # Packed mask specifically for PainterlyErosionRibbonShader:
    # R = broad calligraphic brush silhouette, G = blazing white-gold core streak, B = fine dry-brush & embers
    broad = np.clip((max_ch - 0.02) / 0.42, 0.0, 1.0) ** 0.72 * v_fade
    core = np.clip((lum - 0.36) / 0.56, 0.0, 1.0) ** 1.15 * v_fade
    detail = np.clip(np.abs(max_ch - cv2.GaussianBlur(max_ch, (0, 0), 4.0)) * 5.0 * v_fade, 0.0, 1.0)
    packed = np.stack([broad, core, detail, alpha], axis=-1)
    save_webp(packed, OUT_DIR / "vfx_ribbon_packed.webp", quality=90)


def bake_ground_scorch() -> None:
    rgb = load_rgb("raw_ground_scorch", 512)
    rm = radial_mask(512, inner=0.40, outer=0.492)
    max_ch = np.max(rgb, axis=-1)
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]

    # Full-color scorched crater RGBA
    alpha = np.clip((max_ch - 0.025) / 0.30, 0.0, 1.0) ** 0.76 * rm
    rgba = np.concatenate(
        [
            np.clip(rgb * 255.0, 0, 255).astype(np.uint8),
            np.clip(alpha * 255.0, 0, 255).astype(np.uint8)[..., None],
        ],
        axis=-1,
    )
    save_webp(rgba, OUT_DIR / "vfx_ground_scorch.webp", quality=90)

    # Packed mask for GroundScorchGlyphShaderMaterial:
    # R = charred soot body, G = glowing molten fissure cracks, B = stone rubble/rim chips
    warm_crack = np.clip((rgb[..., 0] - rgb[..., 2] * 0.88) * 2.2, 0.0, 1.0) * np.clip((lum - 0.20) * 2.6, 0.0, 1.0)
    soot = np.clip(alpha * (1.0 - warm_crack * 0.35) * 0.95 + rm * 0.30 * (max_ch > 0.035), 0.0, 1.0)
    rubble = np.clip(np.abs(lum - cv2.GaussianBlur(lum, (0, 0), 3.0)) * 4.5 * rm, 0.0, 1.0)

    packed = np.stack([soot, np.clip(warm_crack * rm, 0.0, 1.0), rubble, alpha], axis=-1)
    save_webp(packed, OUT_DIR / "vfx_scorch_packed.webp", quality=90)


def bake_flipbook_4x4(prefix: str, out_name: str) -> None:
    rgb = load_rgb(prefix, 512)
    cell = 128
    # Per-cell radial + edge safety feather so neighboring 4x4 frames NEVER bleed during mipmap/UV sampling!
    cy, cx = np.mgrid[0:cell, 0:cell].astype(np.float32)
    half = (cell - 1) * 0.5
    r = np.hypot(cx - half, cy - half) / cell
    cell_mask = np.clip((0.485 - r) / 0.08, 0.0, 1.0)
    cell_mask = cell_mask * cell_mask * (3.0 - 2.0 * cell_mask)
    grid_mask = np.tile(cell_mask, (4, 4))

    max_ch = np.max(rgb, axis=-1)
    alpha = np.clip((max_ch - 0.03) / 0.42, 0.0, 1.0) ** 0.78 * grid_mask
    rgba = np.concatenate(
        [
            np.clip(rgb * 255.0, 0, 255).astype(np.uint8),
            np.clip(alpha * 255.0, 0, 255).astype(np.uint8)[..., None],
        ],
        axis=-1,
    )
    save_webp(rgba, OUT_DIR / out_name, quality=88)


def main() -> None:
    steps = [
        ("bronze_yunlei", bake_bronze),
        ("dragon_scales", bake_dragon_scales),
        ("courtyard_stone", bake_courtyard_stone),
        ("daoist_seal", bake_daoist_seal),
        ("ink_ribbon", bake_ink_ribbon),
        ("ground_scorch", bake_ground_scorch),
        ("flipbook_fire", lambda: bake_flipbook_4x4("raw_flipbook_fire", "vfx_flipbook_fire.webp")),
        ("flipbook_frost", lambda: bake_flipbook_4x4("raw_flipbook_frost", "vfx_flipbook_frost.webp")),
    ]
    for name, fn in steps:
        try:
            fn()
            print(f"[OK] baked {name}")
        except Exception as exc:
            print(f"[FAIL] {name}: {exc}", file=sys.stderr)
            raise

    total_kb = sum(p.stat().st_size for p in OUT_DIR.glob("*")) / 1024.0
    print(f"\nBaked all PBR & VFX assets to {OUT_DIR} (total {total_kb:.1f} KB):")
    for p in sorted(OUT_DIR.glob("*")):
        print(f"  - {p.name:28s} {p.stat().st_size / 1024.0:6.1f} KB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Bake PBR & VFX textures.")
    parser.add_argument("--src-dir", type=Path, default=None, help="Source plates directory")
    args = parser.parse_args()
    if args.src_dir:
        ARTIFACT_DIR = args.src_dir
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    main()
