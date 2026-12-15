#!/usr/bin/env python3
"""
Hybrid AI-Detail + Substance-Grade Procedural PBR Baker for 《万法归宗》 (Round 18 Sword & Dragon Upgrade)
Combines high-frequency hand-painted relief from source master plates with pixel-exact 3D UV anatomy:
  1. `mat_sword_{albedo,normal,roughness,emissive}` — UV-locked 8-Facet Immortal Han-Jian:
     Fine Tamahagane Damascus steel grain + AI-engraved Yunlei filigree shoulders + dark Xuan-Tie fuller
     inlaid with glowing gilded sword runes + wavy quench Hamon + mirror-polished silver cutting edges.
  2. `mat_dragon_{albedo,normal,roughness,emissive}` — UV-locked Eastern Celestial Ice Dragon (`repeatY=1`):
     Graceful curved-shoulder pointed crystal dragon scales pointing strictly Head->Tail (+U) +
     rotated hand-painted filigree micro-detail + interlocked flank rim + segmented jade-ivory belly scutes (`v=0.5`)
     + glowing glacial-cyan dorsal spirit meridian vein (`v=0/1`).
  3. `vfx_ribbon_packed.webp` — Crisp contrast-enhanced hand-painted calligraphy flying-white ribbon mask.
  4. `vfx_daoist_seal.webp` — Crisp neutral tint-ready silver-ivory 8-sword Bagua seal master plate.
"""

from pathlib import Path
import math
import cv2
import numpy as np
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT_DIR / "scripts" / "source_plates"
OUT_DIR = ROOT_DIR / "public" / "assets" / "vfx"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def smoothstep(edge0, edge1, x: np.ndarray) -> np.ndarray:
    diff = edge1 - edge0
    if isinstance(diff, (int, float)):
        if abs(diff) < 1e-6:
            return np.zeros_like(x, dtype=np.float32)
        t = np.clip((x - edge0) / diff, 0.0, 1.0)
    else:
        safe_diff = np.where(np.abs(diff) < 1e-6, 1e-6, diff)
        t = np.clip((x - edge0) / safe_diff, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def tileable_fbm(
    size: int,
    base_freq_x: int,
    base_freq_y: int,
    octaves: int = 4,
    seed: int = 42,
    persistence: float = 0.5,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    y_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    x_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    xx, yy = np.meshgrid(x_lin, y_lin)

    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    amp_sum = 0.0
    for o in range(octaves):
        fx = max(1, base_freq_x * (1 << o))
        fy = max(1, base_freq_y * (1 << o))
        grid = rng.random((fy, fx), dtype=np.float32)

        gx = xx * fx
        gy = yy * fy
        x0 = np.floor(gx).astype(np.int32) % fx
        y0 = np.floor(gy).astype(np.int32) % fy
        x1 = (x0 + 1) % fx
        y1 = (y0 + 1) % fy
        tx = gx - np.floor(gx)
        ty = gy - np.floor(gy)
        sx = tx * tx * (3.0 - 2.0 * tx)
        sy = ty * ty * (3.0 - 2.0 * ty)

        c00 = grid[y0, x0]
        c10 = grid[y0, x1]
        c01 = grid[y1, x0]
        c11 = grid[y1, x1]
        nx0 = c00 + (c10 - c00) * sx
        nx1 = c01 + (c11 - c01) * sx
        val = nx0 + (nx1 - nx0) * sy

        acc += val * amp
        amp_sum += amp
        amp *= persistence
    return acc / max(1e-6, amp_sum)


def bake_normal_map(height: np.ndarray, strength: float = 4.4) -> np.ndarray:
    pad = 16
    hp = np.pad(height.astype(np.float32), pad, mode="wrap")
    h_fine = cv2.GaussianBlur(hp, (0, 0), 0.55)
    h_med = cv2.GaussianBlur(hp, (0, 0), 1.55)
    h_macro = cv2.GaussianBlur(hp, (0, 0), 3.4)

    gx = (
        cv2.Scharr(h_fine, cv2.CV_32F, 1, 0) * 0.52
        + cv2.Scharr(h_med, cv2.CV_32F, 1, 0) * 0.33
        + cv2.Scharr(h_macro, cv2.CV_32F, 1, 0) * 0.15
    ) / 32.0
    gy = (
        cv2.Scharr(h_fine, cv2.CV_32F, 0, 1) * 0.52
        + cv2.Scharr(h_med, cv2.CV_32F, 0, 1) * 0.33
        + cv2.Scharr(h_macro, cv2.CV_32F, 0, 1) * 0.15
    ) / 32.0

    gx = gx[pad:-pad, pad:-pad] * strength
    gy = gy[pad:-pad, pad:-pad] * strength

    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= norm
    ny /= norm
    nz /= norm
    normal_rgb = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)
    return np.clip(normal_rgb * 255.0, 0, 255).astype(np.uint8)


def load_source_gray(name: str, size: int = 512, rot90: int = 0) -> np.ndarray | None:
    p = SRC_DIR / name
    if not p.exists():
        return None
    img = Image.open(p).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    if rot90:
        arr = np.rot90(arr, k=rot90)
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    return lum


def save_jpg(arr_01: np.ndarray, path: Path, quality: int = 90) -> None:
    u8 = np.clip(arr_01 * 255.0, 0, 255).astype(np.uint8) if arr_01.dtype != np.uint8 else arr_01
    Image.fromarray(u8).save(path, format="JPEG", quality=quality, optimize=True)


def save_webp(arr: np.ndarray, path: Path, quality: int = 88) -> None:
    u8 = np.clip(arr * 255.0, 0, 255).astype(np.uint8) if arr.dtype != np.uint8 else arr
    Image.fromarray(u8).save(path, format="WEBP", quality=quality, method=4)


# =============================================================================
# 1. HYBRID IMMORTAL HAN-JIAN DAMASCUS SWORD PBR SET (`mat_sword_*`)
# =============================================================================

def bake_immortal_sword(size: int = 512) -> None:
    y_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    x_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    u, v = np.meshgrid(x_lin, y_lin)

    d_fuller = np.minimum(np.minimum(np.abs(u - 0.0), np.abs(u - 0.5)), np.abs(u - 1.0))
    d_edge = np.minimum(np.abs(u - 0.25), np.abs(u - 0.75))
    d_ridge = np.abs(((u * 4.0) % 1.0) - 0.5) * 0.25

    # Extract authentic fine Shang-Zhou Yunlei cloud-scroll relief from AI bronze master (strip eyes via tight tile band!)
    bronze_lum = load_source_gray("src_bronze_albedo.jpg", size=size)
    if bronze_lum is not None:
        # Take the clean intricate Yunlei cloud-fret band (top 28% has zero monster eyes!) and tile seamlessly
        band = bronze_lum[8:136, :]
        band_tiled = np.tile(band, (4, 1))
        band_blur = cv2.GaussianBlur(band_tiled, (0, 0), 4.0)
        yunlei_hi = np.clip((band_tiled - band_blur) * 3.8 + 0.5, 0.0, 1.0)
        yunlei_gold = smoothstep(0.60, 0.88, yunlei_hi)
    else:
        yunlei_hi = np.full((size, size), 0.5, dtype=np.float32)
        yunlei_gold = np.zeros((size, size), dtype=np.float32)

    # High-frequency fine Tamahagane / folded Damascus steel grain (tight forged ripples + longitudinal brushing!)
    warp_a = tileable_fbm(size, 10, 4, octaves=4, seed=111, persistence=0.52)
    warp_b = tileable_fbm(size, 24, 10, octaves=3, seed=222, persistence=0.48)
    brushed = tileable_fbm(size, 64, 4, octaves=2, seed=333, persistence=0.5)
    micro = tileable_fbm(size, 48, 48, octaves=2, seed=444, persistence=0.45)

    # Fine 44-layer folded Damascus steel strata (crisp metallic flow, zero wide blurry blobs!)
    d_phase = (
        u * 2.0 * math.pi * 44.0
        + np.sin(v * 2.0 * math.pi * 4.0) * 1.6
        + (warp_a - 0.5) * 14.0
        + (warp_b - 0.5) * 5.2
    )
    damascus_fine = 0.5 + 0.5 * np.sin(d_phase)
    damascus_layer = np.power(damascus_fine, 0.85) * 0.65 + (0.5 + 0.5 * np.sin(d_phase * 2.0 + 1.1)) * 0.35
    # Subtle forged hammer-dimple modulation
    damascus_layer = np.clip(damascus_layer * 0.78 + brushed * 0.22, 0.0, 1.0)

    # Crisp wavy Hamon quench line (`烧刃波浪线`) separating Xuan-Tie core from mirror-silver edge
    hamon_wave = (
        0.048
        + 0.0085 * np.sin(v * 2.0 * math.pi * 8.0 + warp_a * 2.4)
        + 0.0035 * np.sin(v * 2.0 * math.pi * 20.0)
    )
    edge_zone = 1.0 - smoothstep(hamon_wave - 0.009, hamon_wave + 0.004, d_edge)
    hamon_frost = np.exp(-np.square((d_edge - hamon_wave) / 0.0075))
    razor_edge = 1.0 - smoothstep(0.0, 0.018, d_edge)

    # Anatomical blade zones: recessed Xuan-Tie fuller, twin raised gilded rails, Yunlei engraved shoulder band, crisp bevel ridge
    fuller_recess = 1.0 - smoothstep(0.042, 0.056, d_fuller)
    fillet_rail = np.exp(-np.square((d_fuller - 0.059) / 0.0055))
    shoulder_band = smoothstep(0.062, 0.072, d_fuller) * (1.0 - smoothstep(0.115, 0.132, d_fuller))
    ridge_crest = np.exp(-np.square(d_ridge / 0.011)) * (1.0 - fuller_recess) * (1.0 - edge_zone * 0.75)

    # Intricate inlaid golden Taoist cloud-sword filigree inside fuller (hybrid AI Yunlei + razor star-line spine)
    star_canvas = np.zeros((size, size), dtype=np.float32)
    for fuller_u in (0.0, 0.5):
        cx = fuller_u * size
        for ox in (-size, 0, size):
            x_i = int(round(cx + ox))
            if -16 <= x_i <= size + 16:
                cv2.line(star_canvas, (x_i, 0), (x_i, size), 0.55, 1, lineType=cv2.LINE_AA)
        for m in range(6):
            yc = int(round((m + 0.5) * (size / 6.0)))
            for ox in (-size, 0, size):
                x_i = int(round(cx + ox))
                if -16 <= x_i <= size + 16:
                    # Crisp 4-point celestial diamond star inlaid along sword spine
                    pts = np.array([[x_i, yc - 9], [x_i + 6, yc], [x_i, yc + 9], [x_i - 6, yc]], dtype=np.int32)
                    cv2.polylines(star_canvas, [pts], True, 0.95, 1, lineType=cv2.LINE_AA)
                    cv2.circle(star_canvas, (x_i, yc), 2, 1.0, -1, lineType=cv2.LINE_AA)

    fuller_inlay = np.clip((yunlei_gold * 0.88 + star_canvas) * fuller_recess, 0.0, 1.0)
    shoulder_engraving = (yunlei_hi - 0.5) * shoulder_band
    inlay_halo = cv2.GaussianBlur(fuller_inlay, (0, 0), 1.8)

    # --- ARISTOCRATIC COLD XUAN-TIE STEEL + SILVER EDGE + GILDED INLAY PALETTE (Anti-Bloom Calibrated v3!) ---
    col_xuan_fuller = np.array([0.032, 0.048, 0.075], dtype=np.float32)   # Deep obsidian-navy Xuan-Tie fuller
    col_steel_dark = np.array([0.105, 0.145, 0.195], dtype=np.float32)    # Cold quenched dark gunmetal Damascus strata
    col_steel_mid = np.array([0.275, 0.335, 0.415], dtype=np.float32)     # Satin brushed cold Xuan-Tie steel
    col_steel_bright = np.array([0.485, 0.560, 0.645], dtype=np.float32)  # Gleaming Damascus ridge sheen (no HDR clip!)
    col_edge_mirror = np.array([0.745, 0.820, 0.895], dtype=np.float32)   # Razor honed frost-silver cutting edge
    col_gold_inlay = np.array([0.90, 0.68, 0.24], dtype=np.float32)       # Burnished imperial Shang-Zhou gold inlay
    col_gold_hot = np.array([1.00, 0.88, 0.48], dtype=np.float32)         # Celestial star-rune gold highlight

    # Subtle steel value sweep: darker near fuller -> gleaming steel toward edge
    blade_grad = smoothstep(0.06, 0.21, d_fuller)
    albedo = col_steel_dark + (col_steel_mid - col_steel_dark) * (0.30 + 0.70 * damascus_layer)[..., None]
    albedo = albedo * (1.0 - blade_grad[..., None] * 0.48) + col_steel_bright * (blade_grad[..., None] * 0.48 * (0.60 + 0.40 * damascus_layer[..., None]))
    # Engrave subtle Yunlei cloud-relief patina along the bevel shoulders
    albedo = np.clip(albedo + shoulder_engraving[..., None] * 0.24, 0.0, 1.0)
    # Highlight crisp central facet ridge
    albedo = np.clip(albedo + ridge_crest[..., None] * np.array([0.11, 0.14, 0.17], dtype=np.float32), 0.0, 1.0)
    # Wavy Hamon quench mist + honed cutting edge (capped below bloom whiteout!)
    albedo = albedo * (1.0 - edge_zone[..., None]) + col_edge_mirror * edge_zone[..., None]
    albedo = np.clip(albedo + hamon_frost[..., None] * np.array([0.11, 0.14, 0.17], dtype=np.float32) + razor_edge[..., None] * 0.05, 0.0, 0.90)
    # Recessed Xuan-Tie fuller + raised golden rails + engraved AI Yunlei gold inlay
    albedo = albedo * (1.0 - fuller_recess[..., None]) + (col_xuan_fuller * (0.75 + 0.45 * yunlei_hi[..., None])) * fuller_recess[..., None]
    rail_m = np.clip(fillet_rail * 0.95, 0.0, 1.0)[..., None]
    albedo = albedo * (1.0 - rail_m) + col_gold_inlay * rail_m
    inlay_m = np.clip(fuller_inlay, 0.0, 1.0)[..., None]
    albedo = albedo * (1.0 - inlay_m) + (col_gold_inlay * 0.62 + col_gold_hot * 0.38) * inlay_m
    albedo = np.clip(albedo + (micro[..., None] - 0.5) * 0.025, 0.0, 1.0)

    # --- TRUE HEIGHT MAP -> RAZOR TANGENT-SPACE NORMAL ---
    height = (
        0.52
        + (damascus_layer - 0.5) * 0.075
        + shoulder_engraving * 0.26
        + ridge_crest * 0.18
        + edge_zone * 0.05
        - razor_edge * 0.08
        - fuller_recess * 0.38
        + fillet_rail * 0.18
        + fuller_inlay * 0.20
        + (brushed - 0.5) * 0.025
    )
    normal_u8 = bake_normal_map(np.clip(height, 0.0, 1.0), strength=5.0)

    # --- PHYSICALLY ACCURATE ROUGHNESS (Brushed satin bevels + matte fuller + honed edge, zero chrome whiteout!) ---
    rough = (
        0.42
        - damascus_layer * 0.10
        - blade_grad * 0.06
        - ridge_crest * 0.08
        - edge_zone * 0.14
        - razor_edge * 0.04
        + fuller_recess * 0.32
        - shoulder_engraving * 0.08
        - fillet_rail * 0.14
        - fuller_inlay * 0.22
    )
    rough_rgb = np.repeat(np.clip(rough + (micro - 0.5) * 0.03, 0.16, 0.78)[..., None], 3, axis=-1)

    # --- SELECTIVE EMISSIVE (Strictly inlaid gold sword runes & stars < 7% area — warm glow, zero white blowout!) ---
    emissive = (
        fuller_inlay[..., None] * np.array([1.0, 0.76, 0.28], dtype=np.float32) * 0.84
        + inlay_halo[..., None] * np.array([0.78, 0.48, 0.12], dtype=np.float32) * 0.24
        + fillet_rail[..., None] * np.array([0.72, 0.54, 0.18], dtype=np.float32) * 0.12
    )
    emissive = np.clip(emissive, 0.0, 1.0)

    save_jpg(albedo, OUT_DIR / "mat_sword_albedo.jpg", quality=90)
    save_webp(normal_u8, OUT_DIR / "mat_sword_normal.webp", quality=92)
    save_jpg(rough_rgb, OUT_DIR / "mat_sword_roughness.jpg", quality=86)
    save_jpg(emissive, OUT_DIR / "mat_sword_emissive.jpg", quality=86)


# =============================================================================
# 2. HYBRID ANATOMICAL EASTERN ICE DRAGON SCALE + BELLY ARMOR PBR (`mat_dragon_*`)
# =============================================================================

def bake_anatomical_dragon(size: int = 512) -> None:
    y_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    x_lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    u, v = np.meshgrid(x_lin, y_lin)

    ice_crack = tileable_fbm(size, 14, 14, octaves=4, seed=404, persistence=0.58)
    fine_frost = tileable_fbm(size, 32, 32, octaves=3, seed=505, persistence=0.52)

    # Extract rotated (Head->Tail!) hand-painted carved dragon-scale filigree micro-relief from original AI plate!
    src_dragon_lum = load_source_gray("src_dragon_albedo.jpg", size=size, rot90=1)
    if src_dragon_lum is not None:
        # Crop inner 88% to discard old dark seam border, resize seamlessly
        m = int(size * 0.06)
        inner = cv2.resize(src_dragon_lum[m:-m, m:-m], (size, size), interpolation=cv2.INTER_CUBIC)
        inner_blur = cv2.GaussianBlur(inner, (0, 0), 5.0)
        filigree_hi = np.clip((inner - inner_blur) * 3.0, -0.35, 0.35)
    else:
        filigree_hi = np.zeros((size, size), dtype=np.float32)

    # --- A. ORGANIC CURVED-SHOULDER POINTED EASTERN DRAGON SCALES (pointing strictly +U Head->Tail!) ---
    cols = 8
    rows = 14

    scale_height = np.zeros((size, size), dtype=np.float32)
    scale_rim = np.zeros((size, size), dtype=np.float32)
    scale_keel = np.zeros((size, size), dtype=np.float32)
    scale_ao = np.ones((size, size), dtype=np.float32)
    scale_var = np.zeros((size, size), dtype=np.float32)
    scale_inner_scroll = np.zeros((size, size), dtype=np.float32)

    gu = u * cols
    gv = v * rows
    best_depth = np.full((size, size), -1e9, dtype=np.float32)

    for dr in (-1, 0, 1):
        row_idx = np.floor(gv).astype(np.int32) + dr
        row_wrap = row_idx % rows
        row_shift = (row_wrap % 2) * 0.5
        for dc in (-2, -1, 0, 1):
            col_idx = np.floor(gu - row_shift).astype(np.int32) + dc
            du = (gu - row_shift) - col_idx
            dv = gv - (row_idx + 0.5)

            # Graceful curved-shoulder scalloped Eastern dragon scale (ogive arch with elegant jade point at du=1.36!)
            # Broad rounded shoulders at du in [0.0..0.68], sweeping smoothly into an ogive pointed tip (NO rigid triangle!)
            t_len = np.clip(du / 1.36, 0.0, 1.2)
            # Cosine-bell shoulder + smooth ogive taper (sin(pi * t^0.78)^0.72)
            half_w = 0.68 * np.power(np.clip(np.sin(np.power(np.clip(t_len, 0.0, 1.0), 0.72) * math.pi), 0.0, 1.0), 0.68)
            half_w = np.where(t_len < 0.32, np.maximum(half_w, 0.54 + 0.14 * (t_len / 0.32)), half_w)

            norm_v = np.abs(dv) / np.maximum(0.05, half_w)
            inside = (du >= 0.0) & (du <= 1.36) & (norm_v <= 1.0)

            # Sculpted jade scale dome + raised curved central spine keel + double beveled inner border scroll!
            dome = np.sqrt(np.clip(1.0 - norm_v * norm_v * 0.78, 0.0, 1.0))
            keel = np.exp(-np.square(norm_v / 0.16)) * smoothstep(0.14, 0.42, t_len) * (1.0 - smoothstep(0.90, 1.0, t_len))
            slant = 0.24 + 0.62 * np.power(np.clip(t_len, 0.0, 1.0), 0.62)
            # Double-stepped carved inner border line inside each scale (classic Chinese jade dragon scale relief!)
            inner_groove = np.exp(-np.square((norm_v - 0.76) / 0.065)) * smoothstep(0.28, 0.52, t_len)
            h_local = np.clip(
                slant * (0.70 + 0.30 * dome) + keel * 0.19 - inner_groove * 0.10 - np.power(norm_v, 5.0) * 0.16,
                0.0,
                1.0,
            )

            # Crisp beveled crystal rim highlight strictly along the curved outer lip & pointed tip
            rim_local = smoothstep(0.74, 0.94, norm_v) * (1.0 - smoothstep(0.96, 1.0, norm_v)) * smoothstep(0.28, 0.68, t_len)
            tip_flare = np.exp(-np.square((t_len - 0.92) / 0.095)) * np.exp(-np.square(norm_v / 0.38))
            rim_local = np.clip(rim_local * 0.85 + tip_flare * 0.92, 0.0, 1.0)

            # Deep crisp ambient occlusion shadow cast directly behind each overlapping scale rim!
            casts_shadow = (du >= 0.06) & (du <= 1.50) & (norm_v >= 0.95) & (norm_v <= 1.34)
            shadow_val = np.where(casts_shadow, np.clip(0.26 + (norm_v - 0.95) / 0.39 * 0.74, 0.24, 1.0), 1.0)

            priority = du + (row_wrap % 2) * 0.001
            wins = inside & (priority > best_depth)

            col_wrap = col_idx % cols
            s_hash = np.sin(col_wrap * 12.9898 + row_wrap * 78.233) * 43758.5453
            s_rand = s_hash - np.floor(s_hash)

            best_depth = np.where(wins, priority, best_depth)
            scale_height = np.where(wins, h_local, scale_height)
            scale_rim = np.where(wins, rim_local, scale_rim)
            scale_keel = np.where(wins, keel, scale_keel)
            scale_inner_scroll = np.where(wins, inner_groove, scale_inner_scroll)
            scale_var = np.where(wins, s_rand, scale_var)
            scale_ao = np.where(
                wins,
                np.clip(0.32 + 0.68 * smoothstep(0.0, 0.36, t_len), 0.22, 1.0),
                np.minimum(scale_ao, shadow_val),
            )

    # --- B. SEGMENTED JADE-IVORY VENTRAL BELLY ARMOR PLATES (`v in [0.40, 0.60]`) WITH INTERLOCKED SCALLOPED SEAM ---
    d_belly = np.abs(v - 0.5)
    # Scalloped interlocking wave along the flank-belly transition so scales organically tuck over the belly edge!
    seam_scallop = 0.096 + 0.008 * np.cos(u * 2.0 * math.pi * cols)
    belly_mask = 1.0 - smoothstep(seam_scallop - 0.009, seam_scallop + 0.007, d_belly)
    belly_edge_lip = np.exp(-np.square((d_belly - seam_scallop) / 0.008))

    belly_cols = 10
    curve_u = u * belly_cols + np.square(d_belly / 0.11) * 0.34
    b_frac = curve_u % 1.0
    belly_groove = np.exp(-np.square(np.minimum(b_frac, 1.0 - b_frac) / 0.068))
    belly_mid_crease = np.exp(-np.square((b_frac - 0.48) / 0.045)) * 0.28 * (1.0 - smoothstep(0.0, 0.08, d_belly))
    belly_height = np.clip(
        0.44 + 0.38 * np.power(b_frac, 0.55) - belly_groove * 0.40 - belly_mid_crease * 0.15 + filigree_hi * 0.08,
        0.08,
        0.94,
    )
    belly_lip_rim = np.exp(-np.square((b_frac - 0.89) / 0.055))

    # --- C. LUMINOUS DORSAL SPINE SPIRIT VEIN (`v = 0.0 & 1.0`) ---
    d_dorsal = np.minimum(v, 1.0 - v)
    dorsal_zone = 1.0 - smoothstep(0.028, 0.058, d_dorsal)
    dorsal_vein = np.exp(-np.square(d_dorsal / 0.010)) * (0.62 + 0.38 * np.sin(u * 2.0 * math.pi * cols + ice_crack * 2.5))

    # --- D. ARISTOCRATIC XIANXIA PALETTE (Deep Crow-Indigo -> Dunhuang Sapphire -> Crisp Ice-Rim, Anti-Washout v3!) ---
    col_abyss = np.array([0.012, 0.044, 0.108], dtype=np.float32)       # Deep abyssal indigo scale cavity
    col_sapphire = np.array([0.032, 0.215, 0.435], dtype=np.float32)    # Rich carved Dunhuang sapphire body
    col_jade_teal = np.array([0.088, 0.455, 0.655], dtype=np.float32)   # Translucent cerulean-jade upper bevel
    col_ice_rim = np.array([0.74, 0.93, 0.99], dtype=np.float32)        # Crisp frost-white crystal edge (no HDR washout)
    col_belly_dark = np.array([0.065, 0.195, 0.310], dtype=np.float32)  # Deep carved belly plate groove
    col_belly_jade = np.array([0.46, 0.70, 0.78], dtype=np.float32)     # Satin moonlit celadon-jade ventral plate
    col_belly_ivory = np.array([0.76, 0.87, 0.90], dtype=np.float32)    # Polished ivory-jade belly ridge

    flank_t = np.clip(scale_height * 0.86 + (scale_var - 0.5) * 0.14 + filigree_hi * 0.26, 0.0, 1.0)
    flank_col = col_abyss + (col_sapphire - col_abyss) * smoothstep(0.08, 0.60, flank_t)[..., None]
    flank_col = flank_col + (col_jade_teal - flank_col) * smoothstep(0.48, 0.92, flank_t)[..., None]
    # Crisp internal glacial fracture caustics + embossed inner scale scroll
    caustic = np.power(np.clip(1.0 - np.abs(ice_crack - 0.5) * 5.2, 0.0, 1.0), 2.4) * (scale_height > 0.34)
    flank_col = flank_col * (0.20 + 0.80 * scale_ao[..., None])
    flank_col = flank_col * (1.0 - scale_inner_scroll[..., None] * 0.34)
    flank_col += caustic[..., None] * np.array([0.14, 0.38, 0.50], dtype=np.float32) * 0.46
    flank_col += scale_keel[..., None] * np.array([0.14, 0.30, 0.40], dtype=np.float32)
    flank_col = flank_col * (1.0 - scale_rim[..., None] * 0.68) + col_ice_rim * (scale_rim[..., None] * 0.68)

    belly_col = col_belly_jade + (col_belly_ivory - col_belly_jade) * np.clip(b_frac * 0.85 + belly_lip_rim * 0.32 + filigree_hi * 0.16, 0.0, 1.0)[..., None]
    belly_col = belly_col * (1.0 - belly_groove[..., None] * 0.82 - belly_mid_crease[..., None] * 0.28) + col_belly_dark * (belly_groove[..., None] * 0.82)
    belly_col *= (0.94 + 0.12 * fine_frost[..., None])

    albedo = flank_col * (1.0 - belly_mask[..., None]) + belly_col * belly_mask[..., None]
    # Crisp recessed shadow line + jade rim right where flank scales overlap the belly armor
    albedo = albedo * (1.0 - belly_edge_lip[..., None] * 0.42) + col_ice_rim * (belly_edge_lip[..., None] * 0.22)
    albedo = albedo * (1.0 - dorsal_zone[..., None] * 0.56) + col_abyss * (dorsal_zone[..., None] * 0.56)
    albedo += dorsal_vein[..., None] * np.array([0.55, 0.90, 1.00], dtype=np.float32) * 0.55
    albedo = np.clip(albedo, 0.0, 0.95)

    # --- TRUE HEIGHT MAP -> RAZOR TANGENT-SPACE NORMAL ---
    height = (
        (scale_height + filigree_hi * 0.10) * (1.0 - belly_mask)
        + belly_height * belly_mask
        + belly_edge_lip * 0.20
        + dorsal_vein * 0.18
        + caustic * 0.04
    )
    normal_u8 = bake_normal_map(np.clip(height, 0.0, 1.0), strength=6.0)

    # --- ROUGHNESS (Deep sapphire cavities 0.78 -> carved crystal facets 0.22, zero pale milk glare!) ---
    flank_rough = np.clip(0.76 - scale_height * 0.50 - scale_rim * 0.10 - scale_keel * 0.06, 0.16, 0.80)
    belly_rough = np.clip(0.38 - belly_lip_rim * 0.12 + belly_groove * 0.38, 0.20, 0.76)
    rough = flank_rough * (1.0 - belly_mask) + belly_rough * belly_mask
    rough_rgb = np.repeat(np.clip(rough, 0.16, 0.80)[..., None], 3, axis=-1)

    # --- SELECTIVE EMISSIVE (Disciplined dorsal meridian + delicate scale-lip shimmer, zero cyan flood!) ---
    emissive = (
        dorsal_vein[..., None] * np.array([0.46, 0.90, 1.00], dtype=np.float32) * 0.78
        + scale_rim[..., None] * (1.0 - belly_mask[..., None]) * np.array([0.16, 0.62, 0.90], dtype=np.float32) * 0.34
        + caustic[..., None] * (1.0 - belly_mask[..., None]) * np.array([0.12, 0.52, 0.82], dtype=np.float32) * 0.22
        + belly_edge_lip[..., None] * np.array([0.20, 0.66, 0.88], dtype=np.float32) * 0.18
    )
    emissive = np.clip(emissive, 0.0, 1.0)

    save_jpg(albedo, OUT_DIR / "mat_dragon_albedo.jpg", quality=90)
    save_webp(normal_u8, OUT_DIR / "mat_dragon_normal.webp", quality=92)
    save_jpg(rough_rgb, OUT_DIR / "mat_dragon_roughness.jpg", quality=86)
    save_jpg(emissive, OUT_DIR / "mat_dragon_emissive.jpg", quality=84)


# =============================================================================
# 3. CRISP HAND-PAINTED CALLIGRAPHY RIBBON (`vfx_ribbon_packed.webp`)
# =============================================================================

def enhance_calligraphy_ribbon() -> None:
    """Enhances crispness & core spine sharpness of the AI hand-painted calligraphy ribbon packed mask."""
    src_path = SRC_DIR / "src_ribbon_packed.webp"
    if not src_path.exists():
        return
    img = Image.open(src_path).convert("RGBA")
    arr = np.asarray(img, dtype=np.float32) / 255.0
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]

    # Sharpen broad brush silhouette (R) and tighten incandescent core spine (G) for razor sword-qi & dragon whiskers
    r_blur = cv2.GaussianBlur(r, (0, 0), 1.6)
    r_sharp = np.clip(r + (r - r_blur) * 0.45, 0.0, 1.0)
    g_sharp = np.clip(np.power(g, 1.15) * 1.18, 0.0, 1.0)
    b_sharp = np.clip(np.power(b, 0.92) * 1.12, 0.0, 1.0)
    packed = np.stack([r_sharp, g_sharp, b_sharp, a], axis=-1)
    save_webp(packed, OUT_DIR / "vfx_ribbon_packed.webp", quality=86)


# =============================================================================
# 4. NEUTRAL TINT-READY DAOIST SWORD-BAGUA SEAL (`vfx_daoist_seal.webp`)
# =============================================================================

def optimize_daoist_seal() -> None:
    src_path = SRC_DIR / "src_daoist_seal.webp"
    if not src_path.exists():
        return
    img = Image.open(src_path).convert("RGBA")
    arr = np.asarray(img, dtype=np.float32) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3]

    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    blur = cv2.GaussianBlur(lum, (0, 0), 1.4)
    crisp_lum = np.clip(lum + (lum - blur) * 0.55, 0.0, 1.0)
    neutral = np.clip(np.power(crisp_lum, 0.72) * 1.08, 0.0, 1.0)
    neutral_rgb = np.repeat(neutral[..., None], 3, axis=-1)

    y, x = np.mgrid[0:arr.shape[0], 0:arr.shape[1]].astype(np.float32)
    cx = (arr.shape[1] - 1) * 0.5
    r = np.hypot(x - cx, y - cx) / arr.shape[1]
    rm = smoothstep(0.495, 0.455, r)
    clean_alpha = np.clip(alpha * rm, 0.0, 1.0)

    rgba = np.concatenate(
        [
            np.clip(neutral_rgb * 255.0, 0, 255).astype(np.uint8),
            np.clip(clean_alpha * 255.0, 0, 255).astype(np.uint8)[..., None],
        ],
        axis=-1,
    )
    save_webp(rgba, OUT_DIR / "vfx_daoist_seal.webp", quality=80)


def main() -> None:
    print("Baking Hybrid AI+Procedural Sword, Dragon & Skill VFX PBR textures (v2)...")
    bake_immortal_sword(512)
    print("  [OK] mat_sword_{albedo,normal,roughness,emissive}")
    bake_anatomical_dragon(512)
    print("  [OK] mat_dragon_{albedo,normal,roughness,emissive}")
    enhance_calligraphy_ribbon()
    print("  [OK] vfx_ribbon_packed.webp")
    optimize_daoist_seal()
    print("  [OK] vfx_daoist_seal.webp")


if __name__ == "__main__":
    main()
