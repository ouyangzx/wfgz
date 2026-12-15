#!/usr/bin/env python3
"""
Guochao UI 9-Slice & Core Icon Atlas Packer for 《万法归宗》
Packs `ui_chrome_9slice_sheet` (3x2) + `ui_icons_sheet_1` (4x2) into:
  - public/assets/ui/ui_core_atlas.webp       (1024x512 tightly packed RGBA WebP)
  - src/xianxia/ui/uiAtlasManifest.ts         (auto-generated exact pixel rects + 9-slice insets)
Also builds a comprehensive dark #0f172a QA contact sheet covering ALL Wave 1 Part 2 assets!
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw


REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = Path(os.environ.get("WANFA_PLATES_DIR", str(REPO_ROOT / "scripts" / "source_plates")))
UI_DIR = REPO_ROOT / "public" / "assets" / "ui"
VFX_DIR = REPO_ROOT / "public" / "assets" / "vfx"
SPRITES_DIR = REPO_ROOT / "public" / "assets" / "sprites"
MANIFEST_PATH = REPO_ROOT / "src" / "xianxia" / "ui" / "uiAtlasManifest.ts"


def _import_helpers():
    import importlib.util
    spec = importlib.util.spec_from_file_location("bake_wave1_part2", REPO_ROOT / "scripts" / "bake-wave1-part2.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def symmetrize_4quad(rgba: Image.Image) -> Image.Image:
    """Enforce exact 4-quadrant mirror symmetry from top-left quadrant for flawless 9-slice corners."""
    w, h = rgba.size
    hw, hh = w // 2, h // 2
    tl = rgba.crop((0, 0, hw, hh))
    tr = tl.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    bl = tl.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    br = tr.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(tl, (0, 0))
    out.paste(tr, (w - hw, 0))
    out.paste(bl, (0, h - hh))
    out.paste(br, (w - hw, h - hh))
    return out


def symmetrize_lr(rgba: Image.Image) -> Image.Image:
    """Enforce exact left-right mirror symmetry for pill buttons & lotus-crested card frames."""
    w, h = rgba.size
    hw = w // 2
    left = rgba.crop((0, 0, hw, h))
    right = left.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(left, (0, 0))
    out.paste(right, (w - hw, 0))
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Pack Guochao UI Atlas + Manifest + Dark QA Sheet")
    parser.add_argument("--src-dir", type=Path, default=DEFAULT_SRC)
    parser.add_argument("--qa-out", type=Path, default=REPO_ROOT / "scripts" / "qa_output" / "wave1_part2_dark_qa.png")
    args = parser.parse_args()
    src_dir: Path = args.src_dir

    helpers = _import_helpers()
    find_latest_fn = helpers.find_latest
    key_mag = helpers.key_magenta_and_defringe
    trim_fit = helpers.trim_and_fit

    UI_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    args.qa_out.parent.mkdir(parents=True, exist_ok=True)

    chrome_src = find_latest_fn(src_dir, "ui_chrome_9slice_sheet")
    icons_src = find_latest_fn(src_dir, "ui_icons_sheet_1")
    chrome_img = Image.open(chrome_src).convert("RGB")
    icons_img = Image.open(icons_src).convert("RGB")

    # Slice 3x2 chrome sheet
    cw, ch = chrome_img.size
    c_col = cw // 3
    c_row = ch // 2
    raw_chrome = {
        "frame_jade_modal": chrome_img.crop((0, 0, c_col, c_row)),
        "btn_cinnabar_pill": chrome_img.crop((c_col, 0, c_col * 2, c_row)),
        "frame_gold_card": chrome_img.crop((c_col * 2, 0, cw, c_row)),
        "ring_lotus_btn": chrome_img.crop((0, c_row, c_col, ch)),
        "reticle_focus": chrome_img.crop((c_col, c_row, c_col * 2, ch)),
        "seal_boss_break": chrome_img.crop((c_col * 2, c_row, cw, ch)),
    }

    # Slice 4x2 icon sheet
    iw, ih = icons_img.size
    i_col = iw // 4
    i_row = ih // 2
    icon_names = [
        ("icon_sword", 0, 0),
        ("icon_ice_dragon", 1, 0),
        ("icon_thunder", 2, 0),
        ("icon_fire_furnace", 3, 0),
        ("icon_ultimate", 0, 1),
        ("icon_parry", 1, 1),
        ("icon_ad_seal", 2, 1),
        ("icon_spirit_stone", 3, 1),
    ]

    # Tightly pack into 1024x512 RGBA WebP (0 wasted transparent space -> compact ~90KB!)
    atlas = Image.new("RGBA", (1024, 512), (0, 0, 0, 0))
    manifest: dict[str, dict] = {}

    def place(name: str, rgba: Image.Image, x: int, y: int, slice_info: dict | None = None) -> None:
        atlas.paste(rgba, (x, y), rgba)
        entry = {"x": x, "y": y, "w": rgba.width, "h": rgba.height}
        if slice_info:
            entry["slice"] = slice_info
        manifest[name] = entry

    # Left half (x=0..508): 6 Guochao UI chrome components
    jade_frame = symmetrize_4quad(trim_fit(key_mag(raw_chrome["frame_jade_modal"]), 180, 180, margin=2))
    place("frame_jade_modal", jade_frame, 8, 8, {"left": 46, "right": 46, "top": 46, "bottom": 46})

    gold_card = symmetrize_lr(trim_fit(key_mag(raw_chrome["frame_gold_card"]), 160, 212, margin=2))
    place("frame_gold_card", gold_card, 198, 8, {"left": 32, "right": 32, "top": 52, "bottom": 36})

    cinnabar_btn = symmetrize_lr(trim_fit(key_mag(raw_chrome["btn_cinnabar_pill"]), 244, 80, margin=2))
    place("btn_cinnabar_pill", cinnabar_btn, 8, 228, {"left": 56, "right": 56, "top": 20, "bottom": 20})

    ring_lotus = trim_fit(key_mag(raw_chrome["ring_lotus_btn"]), 160, 160, margin=2)
    place("ring_lotus_btn", ring_lotus, 8, 326)

    reticle = trim_fit(key_mag(raw_chrome["reticle_focus"]), 160, 160, margin=2)
    place("reticle_focus", reticle, 178, 326)

    seal_break = trim_fit(key_mag(raw_chrome["seal_boss_break"]), 160, 160, margin=2)
    place("seal_boss_break", seal_break, 348, 326)

    # Right half (x=520..1020): 8 crisp 116x116 icons in 4x2 grid (124px stride -> 8px clean gutter!)
    icon_rgba_map: dict[str, Image.Image] = {}
    for name, col, row in icon_names:
        cell = icons_img.crop((col * i_col, row * i_row, (col + 1) * i_col, (row + 1) * i_row))
        baked = trim_fit(key_mag(cell), 116, 116, margin=4)
        px = 524 + col * 124
        py = 24 + row * 136
        place(name, baked, px, py)
        icon_rgba_map[name] = baked

    atlas_out = UI_DIR / "ui_core_atlas.webp"
    atlas.save(atlas_out, format="WEBP", quality=78, method=5)
    print(f"=== Packed Guochao UI Atlas ===")
    print(f"  [OK] ui/{atlas_out.name}: {atlas_out.stat().st_size / 1024:.1f} KB (1024x512 RGBA WebP)")

    # Emit TypeScript manifest (`src/xianxia/ui/uiAtlasManifest.ts`)
    lines = [
        "/**",
        " * Auto-generated by scripts/pack-ui-atlas.py — DO NOT EDIT BY HAND.",
        " * Exact pixel rectangles & 9-slice insets for `public/assets/ui/ui_core_atlas.webp` (1024x512).",
        " */",
        "",
        "export interface UiAtlasSlice {",
        "  readonly left: number;",
        "  readonly right: number;",
        "  readonly top: number;",
        "  readonly bottom: number;",
        "}",
        "",
        "export interface UiAtlasRect {",
        "  readonly x: number;",
        "  readonly y: number;",
        "  readonly w: number;",
        "  readonly h: number;",
        "  readonly slice?: UiAtlasSlice;",
        "}",
        "",
        "export const UI_ATLAS_WIDTH = 1024;",
        "export const UI_ATLAS_HEIGHT = 512;",
        "",
        "export const UI_ATLAS_RECTS = {",
    ]
    for k, v in manifest.items():
        if "slice" in v:
            sl = v["slice"]
            lines.append(
                f"  {k}: {{ x: {v['x']}, y: {v['y']}, w: {v['w']}, h: {v['h']}, "
                f"slice: {{ left: {sl['left']}, right: {sl['right']}, top: {sl['top']}, bottom: {sl['bottom']} }} }},"
            )
        else:
            lines.append(f"  {k}: {{ x: {v['x']}, y: {v['y']}, w: {v['w']}, h: {v['h']} }},")
    lines.extend([
        "} as const satisfies Record<string, UiAtlasRect>;",
        "",
        "export type UiAtlasSpriteKey = keyof typeof UI_ATLAS_RECTS;",
        "",
    ])
    MANIFEST_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"  [OK] Emitted {MANIFEST_PATH.relative_to(REPO_ROOT)}")

    # Render comprehensive dark #0f172a QA Contact Sheet covering ALL Wave 1 Part 2 baked outputs!
    QA_W, QA_H = 1600, 1180
    qa = Image.new("RGBA", (QA_W, QA_H), (15, 23, 42, 255))
    draw = ImageDraw.Draw(qa)

    def draw_label(x: int, y: int, text: str) -> None:
        draw.rectangle([x, y, x + len(text) * 8 + 12, y + 20], fill=(8, 16, 28, 220))
        draw.text((x + 6, y + 4), text, fill=(250, 220, 120, 255))

    def paste_fit(img: Image.Image, x: int, y: int, w: int, h: int, label: str) -> None:
        draw.rectangle([x - 2, y - 2, x + w + 2, y + h + 2], outline=(56, 86, 108, 255), width=1)
        im = img.convert("RGBA")
        scale = min(w / max(1, im.width), h / max(1, im.height))
        nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
        qa.alpha_composite(im, (x + (w - nw) // 2, y + (h - nh) // 2))
        draw_label(x, y + h + 4, label)

    # Row 1: 4 MatCaps + 3 VFX Brushes
    row1 = [
        (VFX_DIR / "matcap_sword_steel.webp", "MatCap Steel"),
        (VFX_DIR / "matcap_ancient_bronze.webp", "MatCap Bronze"),
        (VFX_DIR / "matcap_ice_jade.webp", "MatCap Jade"),
        (VFX_DIR / "matcap_imperial_gold.webp", "MatCap Gold"),
        (VFX_DIR / "vfx_parry_wave_brush.webp", "VFX Parry Wave"),
        (VFX_DIR / "vfx_slash_arc_brush.webp", "VFX Slash Arc"),
        (VFX_DIR / "vfx_hit_particles_atlas.webp", "VFX Hit 2x2"),
    ]
    for i, (p, lbl) in enumerate(row1):
        if p.exists():
            paste_fit(Image.open(p), 20 + i * 224, 18, 204, 180, lbl)

    # Row 2: Hero v2, Dharma Avatar, Patched crimson_brute cell, Splash+Logo Composite, Boss Warning Banner
    if (SPRITES_DIR / "hero_sword_immortal.png").exists():
        paste_fit(Image.open(SPRITES_DIR / "hero_sword_immortal.png"), 20, 238, 220, 220, "Hero Sword Immortal v2")
    if (SPRITES_DIR / "hero_dharma_avatar.png").exists():
        paste_fit(Image.open(SPRITES_DIR / "hero_dharma_avatar.png"), 256, 238, 220, 220, "Hero Dharma Avatar")
    if (SPRITES_DIR / "minions_atlas.png").exists():
        ma = Image.open(SPRITES_DIR / "minions_atlas.png").convert("RGBA")
        paste_fit(ma.crop((768, 0, 1024, 256)), 492, 238, 220, 220, "Minion (3,0) Crimson Brute")

    # Live composite preview: Splash Keyart + Calligraphy Title Logo overlaid on top 30%!
    if (UI_DIR / "splash_keyart_9x16.webp").exists() and (UI_DIR / "title_logo_wanfa.webp").exists():
        sp = Image.open(UI_DIR / "splash_keyart_9x16.webp").convert("RGBA")
        lg = Image.open(UI_DIR / "title_logo_wanfa.webp").convert("RGBA")
        lg_s = lg.resize((420, 140), Image.Resampling.LANCZOS)
        comp = sp.copy()
        comp.alpha_composite(lg_s, ((comp.width - 420) // 2, 72))
        paste_fit(comp, 736, 238, 240, 426, "Splash 9:16 + Calligraphy Logo")

    if (UI_DIR / "title_logo_wanfa.webp").exists():
        paste_fit(Image.open(UI_DIR / "title_logo_wanfa.webp"), 1000, 238, 576, 192, "Title Logo (simkai.ttf gold)")
    if (SPRITES_DIR / "boss_warning_banner.webp").exists():
        paste_fit(Image.open(SPRITES_DIR / "boss_warning_banner.webp"), 1000, 470, 576, 144, "Boss Warning Banner 4:1")

    # Row 3: Full UI Core Atlas (1024x512) + 48px Mobile Readability Icon Strip!
    paste_fit(atlas, 20, 694, 920, 460, "ui_core_atlas.webp (1024x512)")

    draw_label(980, 694, "48x48 Mobile HUD Readability Strip")
    for idx, (name, _, _) in enumerate(icon_names):
        ic = icon_rgba_map[name].resize((48, 48), Image.Resampling.LANCZOS)
        col = idx % 4
        row = idx // 4
        bx = 980 + col * 140
        by = 730 + row * 96
        draw.rounded_rectangle([bx, by, bx + 56, by + 56], radius=10, fill=(8, 24, 32, 240), outline=(92, 225, 230, 200), width=2)
        qa.alpha_composite(ic, (bx + 4, by + 4))
        draw.text((bx, by + 62), name.replace("icon_", ""), fill=(210, 235, 242, 255))

    qa.convert("RGB").save(args.qa_out, format="PNG", optimize=True)
    print(f"  [OK] Dark #0f172a QA Contact Sheet -> {args.qa_out}")


if __name__ == "__main__":
    main()
