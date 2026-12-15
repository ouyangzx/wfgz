#!/usr/bin/env python3
"""
Wave 1 Part 2 AI Visual Asset Baker for 《万法归宗》
Bakes remaining 12 non-UI-atlas AI master plates + Python calligraphy title logo:
  - public/assets/vfx/matcap_{sword_steel,ancient_bronze,ice_jade,imperial_gold}.webp (256x256 RGB WebP)
  - public/assets/vfx/vfx_parry_wave_brush.webp       (256x256 RGBA WebP)
  - public/assets/vfx/vfx_slash_arc_brush.webp        (512x256 RGBA WebP)
  - public/assets/vfx/vfx_hit_particles_atlas.webp    (512x512 2x2 RGBA WebP)
  - public/assets/sprites/hero_sword_immortal.png     (384x384 FASTOCTREE PNG)
  - public/assets/sprites/hero_dharma_avatar.png      (384x384 FASTOCTREE PNG -> meta_art subpkg)
  - public/assets/sprites/minions_atlas.png           (patch cell (3,0) crimson_brute)
  - public/assets/sprites/boss_warning_banner.webp    (512x128 RGBA WebP -> meta_art subpkg)
  - public/assets/ui/splash_keyart_9x16.webp          (480x854 RGB WebP)
  - public/assets/ui/title_logo_wanfa.webp            (768x256 RGBA WebP via simkai.ttf mask)
"""

from __future__ import annotations

import argparse
from collections import deque
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = Path(os.environ.get("WANFA_PLATES_DIR", str(REPO_ROOT / "scripts" / "source_plates")))
VFX_DIR = REPO_ROOT / "public" / "assets" / "vfx"
SPRITES_DIR = REPO_ROOT / "public" / "assets" / "sprites"
UI_DIR = REPO_ROOT / "public" / "assets" / "ui"


def find_latest(src_dir: Path, prefix: str) -> Path:
    matches = sorted(src_dir.glob(f"{prefix}*"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not matches:
        raise FileNotFoundError(f"Missing plate matching {prefix}* in {src_dir}")
    return matches[0]


def key_magenta_and_defringe(img_rgb: Image.Image) -> Image.Image:
    """Border flood-fill magenta chroma-key + interior hole cutout + spill decontamination."""
    arr = np.asarray(img_rgb.convert("RGBA"), dtype=np.uint8).copy()
    h, w = arr.shape[:2]
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)

    magenta_score = np.minimum(r, b) - g
    dist_mag = np.sqrt((r - 255.0) ** 2 + (g - 0.0) ** 2 + (b - 255.0) ** 2)
    is_bg_cand = (dist_mag < 118.0) | ((magenta_score > 78.0) & (g < 145.0) & (r > 135.0) & (b > 135.0))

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

    strict_mag = (dist_mag < 72.0) | ((magenta_score > 115.0) & (g < 85.0))
    bg |= strict_mag

    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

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
    fringe = (~bg) & near_bg & (magenta_score > 24.0)
    spill_amt = np.clip((magenta_score - 10.0) / 135.0, 0.0, 1.0)
    defringe_mask = (~bg) & (near_bg | (magenta_score > 58.0))
    r_clean = np.where(defringe_mask, r - spill_amt * (r - g) * 0.78, r)
    b_clean = np.where(defringe_mask, b - spill_amt * (b - g) * 0.78, b)
    alpha = np.where(fringe & (magenta_score > 62.0), alpha * 0.2, alpha)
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


def key_white_border_flood(img_rgb: Image.Image) -> Image.Image:
    """Border flood-fill pure-white background removal (preserves white teeth/highlights inside armor)."""
    arr = np.asarray(img_rgb.convert("RGBA"), dtype=np.uint8).copy()
    h, w = arr.shape[:2]
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    mn = np.minimum(np.minimum(r, g), b)
    mx = np.maximum(np.maximum(r, g), b)
    sat = mx - mn
    is_bg_cand = (mn > 224.0) & (sat < 26.0)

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

    # Interior enclosed white pockets (between legs / weapon handle) that are pure white >245
    bg |= (mn > 246.0) & (sat < 10.0)

    bg_pad = np.pad(bg, 1, mode="edge")
    near_bg = bg_pad[:-2, 1:-1] | bg_pad[2:, 1:-1] | bg_pad[1:-1, :-2] | bg_pad[1:-1, 2:]
    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)
    soft_edge = (~bg) & near_bg & (mn > 195.0) & (sat < 30.0)
    alpha = np.where(soft_edge, np.clip((245.0 - mn) / 50.0, 0.0, 1.0) * 255.0, alpha)
    # Darken faint white halo on near-bg outline pixels
    halo = (~bg) & near_bg & (mn > 170.0)
    r = np.where(halo, r * 0.65, r)
    g = np.where(halo, g * 0.65, g)
    b = np.where(halo, b * 0.65, b)

    out = np.stack(
        [
            np.clip(r, 0, 255).astype(np.uint8),
            np.clip(g, 0, 255).astype(np.uint8),
            np.clip(b, 0, 255).astype(np.uint8),
            np.where(alpha < 28, 0, np.where(alpha > 225, 255, alpha)).astype(np.uint8),
        ],
        axis=-1,
    )
    return Image.fromarray(out, mode="RGBA")


def save_quantized_png(rgba: Image.Image, out_path: Path) -> int:
    arr = np.asarray(rgba, dtype=np.uint8).copy()
    a = arr[:, :, 3]
    arr[:, :, 3] = np.where(a <= 18, 0, np.where(a >= 240, 255, a))
    clean = Image.fromarray(arr, mode="RGBA")
    quant = clean.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    quant.save(out_path, format="PNG", optimize=True)
    return out_path.stat().st_size


def trim_and_fit(rgba: Image.Image, target_w: int, target_h: int, margin: int = 10, bottom_align: bool = False) -> Image.Image:
    arr = np.asarray(rgba)
    ys, xs = np.where(arr[:, :, 3] > 28)
    if len(xs) == 0 or len(ys) == 0:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = rgba.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    uw = target_w - margin * 2
    uh = target_h - margin * 2
    scale = min(uw / max(1, cw), uh / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = (target_h - nh - margin) if bottom_align else (target_h - nh) // 2
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def bake_matcap_sphere(src_path: Path, out_path: Path, size: int = 256, quality: int = 82) -> int:
    """Detect exact sphere bounds, crop tightly to 100% diameter, and radially bleed rim into corners."""
    img = Image.open(src_path).convert("RGB")
    arr = np.asarray(img, dtype=np.uint8)
    luma = np.max(arr, axis=2)
    ys, xs = np.where(luma > 18)
    if len(xs) > 0 and len(ys) > 0:
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        cx = 0.5 * (x0 + x1)
        cy = 0.5 * (y0 + y1)
        # Slightly inset by 1.5% so zero dark antialias fringe sits inside the unit circle
        half_d = 0.5 * min(x1 - x0, y1 - y0) * 0.982
        crop_box = (
            max(0, int(round(cx - half_d))),
            max(0, int(round(cy - half_d))),
            min(img.width, int(round(cx + half_d))),
            min(img.height, int(round(cy + half_d))),
        )
        img = img.crop(crop_box)

    resized = img.resize((size, size), Image.Resampling.LANCZOS)
    out = np.asarray(resized, dtype=np.float32)

    # Radially bleed r=0.96 rim pixels outward into r>0.96 corners so Three.js MeshMatcapMaterial never hits black!
    coords = np.linspace(-1.0, 1.0, size, dtype=np.float32)
    yy, xx = np.meshgrid(coords, coords, indexing="ij")
    rr = np.sqrt(xx * xx + yy * yy)
    outside = rr > 0.965
    if np.any(outside):
        scale = 0.955 / np.maximum(rr, 1e-4)
        sx = np.clip(((xx * scale + 1.0) * 0.5 * (size - 1)).round().astype(np.int32), 0, size - 1)
        sy = np.clip(((yy * scale + 1.0) * 0.5 * (size - 1)).round().astype(np.int32), 0, size - 1)
        for c in range(3):
            chan = out[:, :, c]
            chan[outside] = chan[sy[outside], sx[outside]]

    u8 = np.clip(out, 0, 255).astype(np.uint8)
    Image.fromarray(u8, mode="RGB").save(out_path, format="WEBP", quality=quality, method=5)
    return out_path.stat().st_size


def black_to_alpha_rgba(img_rgb: Image.Image, black_floor: float = 0.04, gain: float = 0.36) -> Image.Image:
    arr = np.asarray(img_rgb.convert("RGB"), dtype=np.float32) / 255.0
    peak = np.max(arr, axis=2)
    luma = arr[:, :, 0] * 0.299 + arr[:, :, 1] * 0.587 + arr[:, :, 2] * 0.114
    energy = np.maximum(peak, luma * 1.12)
    alpha = np.clip((energy - black_floor) / gain, 0.0, 1.0)
    alpha = alpha * alpha * (3.0 - 2.0 * alpha)
    rgb = np.clip(arr / np.maximum(0.18, alpha[..., None]), 0.0, 1.0)
    rgba = np.concatenate([rgb, alpha[..., None]], axis=2)
    return Image.fromarray(np.clip(rgba * 255.0, 0, 255).astype(np.uint8), mode="RGBA")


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


def generate_calligraphy_title_logo(out_path: Path) -> int:
    """
    Generate 100% authentic Chinese calligraphy logo '万法归宗' (768x256 RGBA WebP)
    using Windows KaiTi (simkai.ttf) glyph mask + multi-stop brushed antique gold leaf +
    pine-soot dark ink outline + golden glow aura + vermilion '仙' seal stamp.
    ZERO AI garbled strokes!
    """
    W, H = 768, 256
    font_candidates = [
        Path(r"C:\Windows\Fonts\simkai.ttf"),
        Path(r"C:\Windows\Fonts\STKAITI.TTF"),
        Path(r"C:\Windows\Fonts\simfang.ttf"),
        Path(r"C:\Windows\Fonts\msyhbd.ttc"),
    ]
    font_path = next((p for p in font_candidates if p.exists()), None)
    if font_path is None:
        raise FileNotFoundError("No Chinese calligraphy font (simkai.ttf) found in C:\\Windows\\Fonts")

    # 1. Subtle horizontal ink-brush wash flourish behind the 4 characters
    base = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    flourish = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(flourish)
    # Tapered ink-and-gold calligraphic horizon sweep
    pts_top = [(58, 134), (210, 114), (420, 120), (635, 132), (712, 146)]
    pts_bot = [(712, 152), (620, 156), (410, 162), (195, 158), (58, 146)]
    fd.polygon(pts_top + pts_bot, fill=(8, 22, 28, 165))
    fd.line([(82, 186), (628, 178)], fill=(216, 168, 72, 110), width=3)
    flourish = flourish.filter(ImageFilter.GaussianBlur(radius=4.5))
    base = Image.alpha_composite(base, flourish)

    # 2. Build crisp glyph mask for '万 法 归 宗' with heroic rhythmic sizing & bold ink weight
    glyph_mask = Image.new("L", (W, H), 0)
    gm_draw = ImageDraw.Draw(glyph_mask)
    chars = [
        ("万", 148, 86, 46),
        ("法", 136, 234, 58),
        ("归", 136, 376, 56),
        ("宗", 150, 514, 44),
    ]
    for ch, sz, cx, cy in chars:
        fnt = ImageFont.truetype(str(font_path), sz)
        # Bold brush weight via micro-offset calligraphy thickening (preserves sharp KaiTi stroke endings!)
        for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (2, 1), (-1, 1)):
            gm_draw.text((cx + dx, cy + dy), ch, font=fnt, fill=255)

    # 3. Outer dark pine-soot ink shadow + crisp warm golden rim glow
    drop_shadow_mask = glyph_mask.filter(ImageFilter.GaussianBlur(radius=7.5))
    drop_arr = np.zeros((H, W, 4), dtype=np.uint8)
    ds = np.asarray(drop_shadow_mask, dtype=np.float32)
    drop_arr[:, :, 0] = 6
    drop_arr[:, :, 1] = 14
    drop_arr[:, :, 2] = 18
    drop_arr[:, :, 3] = np.clip(ds * 0.92, 0, 235).astype(np.uint8)
    shadow_img = Image.fromarray(drop_arr, mode="RGBA")
    base.alpha_composite(shadow_img, (4, 8))

    # Warm gold celestial aura behind strokes
    glow_mask = glyph_mask.filter(ImageFilter.GaussianBlur(radius=11.0))
    glow_arr = np.zeros((H, W, 4), dtype=np.uint8)
    gm = np.asarray(glow_mask, dtype=np.float32)
    glow_arr[:, :, 0] = 245
    glow_arr[:, :, 1] = 192
    glow_arr[:, :, 2] = 74
    glow_arr[:, :, 3] = np.clip(gm * 0.42, 0, 140).astype(np.uint8)
    base = Image.alpha_composite(base, Image.fromarray(glow_arr, mode="RGBA"))

    # Crisp dark bronze-ink outline (dilated by 3px via MaxFilter)
    outline_mask = glyph_mask.filter(ImageFilter.MaxFilter(7))
    out_arr = np.zeros((H, W, 4), dtype=np.uint8)
    om = np.asarray(outline_mask, dtype=np.uint8)
    out_arr[:, :, 0] = 24
    out_arr[:, :, 1] = 16
    out_arr[:, :, 2] = 10
    out_arr[:, :, 3] = om
    base = Image.alpha_composite(base, Image.fromarray(out_arr, mode="RGBA"))

    # 4. Metallic brushed antique gold-leaf fill inside glyph mask!
    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    xx = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]
    # Diagonal sheen + multi-stop imperial gold gradient (ivory champagne top -> rich antique gold -> amber bronze base)
    t = np.clip((yy - 0.18) / 0.64, 0.0, 1.0)
    rng = np.random.default_rng(42)
    grain = (rng.normal(0.0, 1.0, (H, W)).astype(np.float32) * 0.035)
    sheen = np.exp(-((t - 0.28 - 0.06 * np.sin(xx * 9.0)) ** 2) / 0.018) * 0.34

    r_ch = np.where(t < 0.45, 255.0 - (t / 0.45) * 18.0, 237.0 - ((t - 0.45) / 0.55) * 58.0)
    g_ch = np.where(t < 0.45, 244.0 - (t / 0.45) * 58.0, 186.0 - ((t - 0.45) / 0.55) * 74.0)
    b_ch = np.where(t < 0.45, 200.0 - (t / 0.45) * 118.0, 82.0 - ((t - 0.45) / 0.55) * 44.0)

    r_ch = np.clip(r_ch + sheen * 60.0 + grain * 180.0, 0, 255)
    g_ch = np.clip(g_ch + sheen * 55.0 + grain * 150.0, 0, 255)
    b_ch = np.clip(b_ch + sheen * 75.0 + grain * 90.0, 0, 255)

    # Subtle bevel highlight along top edge of every stroke
    mask_f = np.asarray(glyph_mask, dtype=np.float32) / 255.0
    shifted_down = np.roll(mask_f, 2, axis=0)
    top_bevel = np.clip(mask_f - shifted_down, 0.0, 1.0)
    r_ch = np.clip(r_ch + top_bevel * 42.0, 0, 255)
    g_ch = np.clip(g_ch + top_bevel * 38.0, 0, 255)
    b_ch = np.clip(b_ch + top_bevel * 28.0, 0, 255)

    gold_arr = np.stack(
        [
            r_ch.astype(np.uint8),
            g_ch.astype(np.uint8),
            b_ch.astype(np.uint8),
            np.asarray(glyph_mask, dtype=np.uint8),
        ],
        axis=-1,
    )
    base = Image.alpha_composite(base, Image.fromarray(gold_arr, mode="RGBA"))

    # 5. Authentic Vermilion Cinnabar Seal Stamp ('仙') on right edge
    seal_x, seal_y, seal_s = 664, 114, 44
    seal_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(seal_layer)
    sd.rounded_rectangle([seal_x, seal_y, seal_x + seal_s, seal_y + seal_s], radius=7, fill=(184, 34, 28, 240), outline=(245, 198, 108, 220), width=2)
    sd.rounded_rectangle([seal_x + 4, seal_y + 4, seal_x + seal_s - 4, seal_y + seal_s - 4], radius=4, outline=(255, 232, 188, 175), width=1)
    seal_font = ImageFont.truetype(str(font_path), 28)
    sd.text((seal_x + 8, seal_y + 7), "仙", font=seal_font, fill=(255, 242, 212, 245))
    base = Image.alpha_composite(base, seal_layer)

    # 6. Delicate subtitle hairline rule underneath
    sub = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    subd = ImageDraw.Draw(sub)
    subd.line([(165, 214), (602, 214)], fill=(232, 190, 96, 155), width=2)
    subd.ellipse([(158, 210), (166, 218)], fill=(116, 245, 232, 220))
    subd.ellipse([(601, 210), (609, 218)], fill=(116, 245, 232, 220))
    base = Image.alpha_composite(base, sub)

    UI_DIR.mkdir(parents=True, exist_ok=True)
    base.save(out_path, format="WEBP", quality=84, method=5)
    return out_path.stat().st_size


def main() -> None:
    parser = argparse.ArgumentParser(description="Bake Wave 1 Part 2 AI Visual Assets")
    parser.add_argument("--src-dir", type=Path, default=DEFAULT_SRC)
    args = parser.parse_args()
    src_dir: Path = args.src_dir

    VFX_DIR.mkdir(parents=True, exist_ok=True)
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    UI_DIR.mkdir(parents=True, exist_ok=True)

    print(f"=== Baking Wave 1 Part 2 AI Assets from {src_dir} ===")

    # 1. Four 256x256 MatCap Spheres -> public/assets/vfx/
    matcaps = [
        ("matcap_sword_steel", "matcap_sword_steel.webp"),
        ("matcap_ancient_bronze", "matcap_ancient_bronze.webp"),
        ("matcap_ice_jade_v3", "matcap_ice_jade.webp"),
        ("matcap_imperial_gold", "matcap_imperial_gold.webp"),
    ]
    for prefix, out_name in matcaps:
        p = find_latest(src_dir, prefix)
        sz = bake_matcap_sphere(p, VFX_DIR / out_name, size=256, quality=82)
        print(f"  [OK] vfx/{out_name}: {sz / 1024:.1f} KB (from {p.name})")

    # 2. Core 2D Combat VFX Brush Pack -> public/assets/vfx/
    parry_src = find_latest(src_dir, "vfx_parry_wave_brush")
    parry_img = Image.open(parry_src).convert("RGB").resize((256, 256), Image.Resampling.LANCZOS)
    parry_rgba = black_to_alpha_rgba(parry_img, black_floor=0.04, gain=0.35)
    parry_out = VFX_DIR / "vfx_parry_wave_brush.webp"
    parry_rgba.save(parry_out, format="WEBP", quality=80, method=5)
    print(f"  [OK] vfx/{parry_out.name}: {parry_out.stat().st_size / 1024:.1f} KB")

    slash_src = find_latest(src_dir, "vfx_slash_arc_brush")
    slash_img = center_crop_aspect(Image.open(slash_src).convert("RGB"), 512, 256)
    slash_rgba = black_to_alpha_rgba(slash_img, black_floor=0.04, gain=0.34)
    slash_out = VFX_DIR / "vfx_slash_arc_brush.webp"
    slash_rgba.save(slash_out, format="WEBP", quality=80, method=5)
    print(f"  [OK] vfx/{slash_out.name}: {slash_out.stat().st_size / 1024:.1f} KB")

    hit_src = find_latest(src_dir, "vfx_hit_particles_atlas")
    hit_img = Image.open(hit_src).convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
    hit_rgba = black_to_alpha_rgba(hit_img, black_floor=0.045, gain=0.34)
    # Clean 4px gutter along center axes (x=254..258, y=254..258) to guarantee 0 quadrant bleed!
    h_arr = np.asarray(hit_rgba, dtype=np.uint8).copy()
    h_arr[:, 254:258, 3] = 0
    h_arr[254:258, :, 3] = 0
    hit_out = VFX_DIR / "vfx_hit_particles_atlas.webp"
    Image.fromarray(h_arr, mode="RGBA").save(hit_out, format="WEBP", quality=80, method=5)
    print(f"  [OK] vfx/{hit_out.name}: {hit_out.stat().st_size / 1024:.1f} KB")

    # 2b. Optimize oversized vfx_daoist_seal.webp if > 110 KB (keeps 512x512 sharpness, saves ~100 KB in vfx_pbr!)
    seal_path = VFX_DIR / "vfx_daoist_seal.webp"
    if seal_path.exists() and seal_path.stat().st_size > 110 * 1024:
        old_kb = seal_path.stat().st_size / 1024
        seal_img = Image.open(seal_path).convert("RGBA")
        if seal_img.size[0] > 512:
            seal_img = seal_img.resize((512, 512), Image.Resampling.LANCZOS)
        seal_img.save(seal_path, format="WEBP", quality=80, method=5)
        print(f"  [OPT] vfx/vfx_daoist_seal.webp: {old_kb:.1f} KB -> {seal_path.stat().st_size / 1024:.1f} KB")

    # 3. Hero Sword Immortal v2 (384x384 FASTOCTREE PNG -> main package sprites/)
    hero_src = find_latest(src_dir, "hero_sword_immortal_v2")
    hero_keyed = key_magenta_and_defringe(Image.open(hero_src))
    hero_baked = trim_and_fit(hero_keyed, 384, 384, margin=10, bottom_align=True)
    hero_out = SPRITES_DIR / "hero_sword_immortal.png"
    sz = save_quantized_png(hero_baked, hero_out)
    print(f"  [OK] sprites/{hero_out.name}: {sz / 1024:.1f} KB (from {hero_src.name})")

    # 4. Hero Golden Dharma Avatar (384x384 FASTOCTREE PNG -> subpackages/meta_art!)
    dharma_src = find_latest(src_dir, "hero_dharma_avatar")
    dharma_img = Image.open(dharma_src).convert("RGB").resize((384, 384), Image.Resampling.LANCZOS)
    dharma_rgba = black_to_alpha_rgba(dharma_img, black_floor=0.045, gain=0.36)
    dharma_out = SPRITES_DIR / "hero_dharma_avatar.png"
    sz = save_quantized_png(dharma_rgba, dharma_out)
    print(f"  [OK] sprites/{dharma_out.name}: {sz / 1024:.1f} KB (meta_art subpkg)")

    # 5. Patch minions_atlas.png cell (3,0) crimson_brute (x=768..1024, y=0..256)
    brute_src = find_latest(src_dir, "minion_crimson_brute")
    brute_keyed = key_white_border_flood(Image.open(brute_src))
    brute_cell = trim_and_fit(brute_keyed, 256, 256, margin=12, bottom_align=True)
    atlas_path = SPRITES_DIR / "minions_atlas.png"
    atlas_img = Image.open(atlas_path).convert("RGBA")
    # Clear cell (3, 0) cleanly then paste crimson_brute
    clear_box = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    atlas_img.paste(clear_box, (768, 0))
    atlas_img.paste(brute_cell, (768, 0), brute_cell)
    sz = save_quantized_png(atlas_img, atlas_path)
    print(f"  [OK] sprites/minions_atlas.png (patched cell 3,0 crimson_brute): {sz / 1024:.1f} KB")

    # 6. Boss Warning Banner (512x128 RGBA WebP -> sprites/ -> moved to subpackages/meta_art!)
    banner_src = find_latest(src_dir, "boss_warning_banner")
    banner_keyed = key_magenta_and_defringe(Image.open(banner_src))
    banner_baked = trim_and_fit(banner_keyed, 512, 128, margin=4, bottom_align=False)
    banner_out = SPRITES_DIR / "boss_warning_banner.webp"
    banner_baked.save(banner_out, format="WEBP", quality=82, method=5)
    print(f"  [OK] sprites/{banner_out.name}: {banner_out.stat().st_size / 1024:.1f} KB (meta_art subpkg)")

    # 7. Splash 9:16 Keyart (480x854 RGB WebP -> public/assets/ui/)
    splash_src = find_latest(src_dir, "splash_keyart_9x16")
    splash_img = center_crop_aspect(Image.open(splash_src).convert("RGB"), 480, 854)
    splash_out = UI_DIR / "splash_keyart_9x16.webp"
    splash_img.save(splash_out, format="WEBP", quality=74, method=5)
    print(f"  [OK] ui/{splash_out.name}: {splash_out.stat().st_size / 1024:.1f} KB")

    # 8. Authentic Calligraphy Title Logo (768x256 RGBA WebP via simkai.ttf mask -> public/assets/ui/)
    logo_out = UI_DIR / "title_logo_wanfa.webp"
    sz = generate_calligraphy_title_logo(logo_out)
    print(f"  [OK] ui/{logo_out.name}: {sz / 1024:.1f} KB (simkai.ttf gold-leaf calligraphy)")


if __name__ == "__main__":
    main()
