"""
Capture a buttery-smooth 5-second live 3D WebGL combat highlight GIF cover (630x500, <= 3.0 MB)
using Playwright native video recording + ffmpeg 2-pass palette GIF encoding with Guochao brand overlay.

Usage:
  python -u scripts/capture-itch-gif.py
"""
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_GIF = ROOT / "dist-itch" / "cover_630x500.gif"
QA_STRIP = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\dd6e8e80-0b90-4974-b65d-f255b4e79e2c\scratch\itch_gif_qa_strip.png"
)
LOGO_PATH = ROOT / "public" / "assets" / "ui" / "title_logo_wanfa.webp"

URL = os.environ.get("WANFA_CAPTURE_URL", "http://localhost:5173/?lang=en")
REC_W, REC_H = 1260, 720  # Native widescreen camera framing (1.5x closer heroic scale!)
CROP_W, CROP_H = 908, 720  # Exact 630:500 = 1.26 aspect crop centered on hero & Bagua arena
OUT_W, OUT_H = 630, 500
FPS = 10
CLIP_SEC = 4.2
MAX_GIF_BYTES = 2_850_000  # Clean headroom under itch.io 3.0 MB limit


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for p in (r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\msyhbd.ttc"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def build_brand_overlay(out_path: Path) -> None:
    """Create crisp 630x500 RGBA brand overlay (top-left gold calligraphy + bottom tagline)."""
    ov = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)

    # Bottom readability gradient
    for y in range(OUT_H - 86, OUT_H):
        t = (y - (OUT_H - 86)) / 86.0
        alpha = int(min(198, (t ** 1.35) * 204))
        draw.line([(0, y), (OUT_W, y)], fill=(5, 16, 22, alpha))

    # Top-left soft backdrop for gold calligraphy logo
    draw.rounded_rectangle([10, 8, 224, 72], radius=14, fill=(6, 20, 26, 138), outline=(232, 194, 107, 120), width=1)
    if LOGO_PATH.exists():
        logo = Image.open(LOGO_PATH).convert("RGBA")
        bbox = logo.getbbox()
        if bbox:
            logo = logo.crop(bbox)
        target_w = 194
        target_h = max(1, int(logo.height * (target_w / max(1, logo.width))))
        if target_h > 54:
            target_h = 54
            target_w = max(1, int(logo.width * (target_h / max(1, logo.height))))
        logo = logo.resize((target_w, target_h), Image.Resampling.LANCZOS)
        ov.alpha_composite(logo, (20, 10 + (58 - target_h) // 2))

    # Crisp gold frame border
    draw.rectangle([0, 0, OUT_W - 1, OUT_H - 1], outline=(232, 194, 107, 175), width=2)

    # Bottom-left English title + hook (readable even at 315x250 itch.io browse grid)
    font_title = load_font(20)
    font_sub = load_font(13)
    draw.text((18, OUT_H - 52), "MYRIAD DAO", font=font_title, fill=(254, 240, 138, 255))
    draw.text(
        (18, OUT_H - 26),
        "3D Xianxia Action-Roguelike TD · Play in Browser",
        font=font_sub,
        fill=(186, 247, 240, 245),
    )

    # Bottom-right badge pill (ASCII-safe crisp label so glyphs never show missing boxes)
    bx1, by1, bx2, by2 = OUT_W - 140, OUT_H - 41, OUT_W - 14, OUT_H - 15
    draw.rounded_rectangle([bx1, by1, bx2, by2], radius=12, fill=(224, 162, 46, 240), outline=(255, 246, 204, 230), width=1)
    draw.text((bx1 + 14, by1 + 5), "HTML5 · EN / ZH", font=load_font(12), fill=(24, 12, 2, 255))
    ov.save(out_path, "PNG")


def pick_flashy_upgrade(page) -> bool:
    cards = page.locator(
        "#levelup-modal [data-choice], #branch-evolution-modal [data-branch-id], #stage-fork-modal [data-fork-id]"
    )
    count = cards.count()
    if count <= 0:
        return False
    preferred = ["Ice Dragon", "Lightning", "Flame Vortex", "Thunder", "Fusion", "Myriad", "冰龙", "雷链", "火域", "引雷塔"]
    chosen_idx = 0
    for i in range(count):
        txt = cards.nth(i).inner_text() or ""
        if any(k in txt for k in preferred):
            chosen_idx = i
            break
    time.sleep(0.32)
    cards.nth(chosen_idx).click(force=True)
    return True


def probe_duration(video_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        text=True,
    ).strip()
    try:
        return float(out)
    except Exception:
        return 12.0


def encode_gif_from_video(video_path: Path, overlay_path: Path, out_gif: Path, start_sec: float, max_colors: int, fps: int) -> int:
    palette_path = video_path.parent / f"palette_{max_colors}.png"
    crop_x = (REC_W - CROP_W) // 2
    vf_base = (
        f"[0:v]fps={fps},crop={CROP_W}:{CROP_H}:{crop_x}:0,scale={OUT_W}:{OUT_H}:flags=lanczos[bg];"
        f"[bg][1:v]overlay=0:0:format=auto"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{start_sec:.2f}",
            "-t",
            f"{CLIP_SEC:.2f}",
            "-i",
            str(video_path),
            "-i",
            str(overlay_path),
            "-filter_complex",
            f"{vf_base},palettegen=max_colors={max_colors}:stats_mode=diff",
            str(palette_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{start_sec:.2f}",
            "-t",
            f"{CLIP_SEC:.2f}",
            "-i",
            str(video_path),
            "-i",
            str(overlay_path),
            "-i",
            str(palette_path),
            "-filter_complex",
            f"{vf_base}[comp];[comp][2:v]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle",
            "-loop",
            "0",
            str(out_gif),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return out_gif.stat().st_size


def build_qa_strip(gif_path: Path, out_strip: Path) -> None:
    im = Image.open(gif_path)
    total = getattr(im, "n_frames", 1)
    indices = [int(i * (total - 1) / 5) for i in range(6)]
    cell_w, cell_h = 315, 250
    sheet = Image.new("RGB", (3 * cell_w + 16, 2 * cell_h + 16), (15, 23, 42))
    for k, fidx in enumerate(indices):
        im.seek(fidx)
        frame = im.convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        r, c = divmod(k, 3)
        sheet.paste(frame, (4 + c * (cell_w + 4), 4 + r * (cell_h + 4)))
    sheet.save(out_strip)


def main() -> int:
    OUT_GIF.parent.mkdir(parents=True, exist_ok=True)
    QA_STRIP.parent.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix="wanfa_vid_"))
    overlay_path = tmp_dir / "overlay.png"
    build_brand_overlay(overlay_path)

    try:
        with sync_playwright() as p:
            # Prefer ANGLE D3D11 hardware WebGL for silky framerate; SwiftShader fallback if needed
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                    "--use-gl=angle",
                    "--use-angle=d3d11",
                ],
            )
            context = browser.new_context(
                viewport={"width": REC_W, "height": REC_H},
                device_scale_factor=1,
                record_video_dir=str(tmp_dir),
                record_video_size={"width": REC_W, "height": REC_H},
            )
            page = context.new_page()
            video_handle = page.video
            print(f"[gif] Loading {URL} ({REC_W}x{REC_H} -> crop {CROP_W}x{CROP_H} -> {OUT_W}x{OUT_H}) ...", flush=True)
            t_boot = time.time()
            page.goto(URL, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_selector("#btn-start-stage", timeout=20000)
            time.sleep(0.8)

            # Start Ch.1 combat
            page.locator("#btn-start-stage").click(force=True)
            time.sleep(0.6)
            guide_close = page.locator("#btn-guide-close")
            if guide_close.count() > 0 and guide_close.is_visible():
                guide_close.click(force=True)

            # Ramp up ~28s to unlock 2+ elemental skills (Ice Dragon / Lightning / Fire Vortex) for vivid multi-element GIF!
            print("[gif] Playing live Ch.1 combat to unlock flashy elemental combos ...", flush=True)
            picks = 0
            t_ramp = time.time()
            while time.time() - t_ramp < 30.0:
                if pick_flashy_upgrade(page):
                    picks += 1
                    print(f"[gif]   Picked upgrade #{picks}", flush=True)
                    page.keyboard.press("e")
                    if picks >= 2:
                        time.sleep(1.2)
                        break
                if int((time.time() - t_ramp) * 2) % 5 == 0:
                    page.mouse.click(REC_W * 0.62, REC_H * 0.50)
                time.sleep(0.25)

            # Dismiss any stray modal and hide outer DOM HUD for clean 3D showcase clip
            for _ in range(3):
                if not pick_flashy_upgrade(page):
                    break
            page.add_style_tag(content="#ui-layer { opacity: 0 !important; pointer-events: none !important; }")
            time.sleep(0.2)

            clip_start_wall = time.time() - t_boot
            print(f"[gif] Recording {CLIP_SEC:.1f}s pure 3D action highlight (t={clip_start_wall:.1f}s, picks={picks}) ...", flush=True)
            # Trigger lively combat choreography during the recording window
            page.keyboard.press("e")
            page.mouse.click(REC_W * 0.58, REC_H * 0.48)
            page.keyboard.press("Space")
            t_clip = time.time()
            step = 0
            while time.time() - t_clip < CLIP_SEC + 0.7:
                if pick_flashy_upgrade(page):
                    print("[gif]   Auto-picked mid-clip upgrade", flush=True)
                if step == 7:
                    page.mouse.click(REC_W * 0.66, REC_H * 0.52)
                if step == 12:
                    page.keyboard.press("Space")
                if step == 16:
                    page.keyboard.press("q")
                step += 1
                time.sleep(0.2)

            context.close()
            browser.close()
            raw_video = Path(video_handle.path())

        vid_dur = probe_duration(raw_video)
        start_sec = max(0.0, min(clip_start_wall + 0.15, max(0.0, vid_dur - CLIP_SEC - 0.1)))
        print(f"[gif] Recorded video duration: {vid_dur:.2f}s -> slicing [{start_sec:.2f}s .. {start_sec + CLIP_SEC:.2f}s]", flush=True)

        final_bytes = 0
        chosen_colors = 128
        for colors in (128, 96, 72, 56):
            chosen_colors = colors
            final_bytes = encode_gif_from_video(raw_video, overlay_path, OUT_GIF, start_sec, max_colors=colors, fps=FPS)
            print(f"[gif] Encoded {colors}-color GIF: {final_bytes / (1024 * 1024):.2f} MB", flush=True)
            if final_bytes <= MAX_GIF_BYTES:
                break

        build_qa_strip(OUT_GIF, QA_STRIP)
        print(f"[gif] DONE -> {OUT_GIF} ({final_bytes / (1024 * 1024):.2f} MB, {chosen_colors} colors)", flush=True)
        print(f"[gif] QA strip -> {QA_STRIP}", flush=True)
        return 0 if final_bytes <= 3 * 1024 * 1024 else 2
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
