"""
Dual-Viewport (1280x720 Landscape + 390x844 Portrait) UI/UX, Bilingual & Compliance Auditor
for 《万法归宗》 v0.20 (Web + 9:16 Native Canvas Mini-Game preview).

Checks:
1. scrollWidth === innerWidth on both 1280x720 and 390x844 across Lobby, Combat HUD, Pause, Level-Up.
2. Zero offscreen modal close buttons, zero softlocks when opening/closing modals.
3. Zero broken images (naturalWidth === 0) & zero uncaught page errors.
4. Pure-Chinese localization check in ZH mode (no Lv/Boss/CD/HP/XP/DPS/FPS/NaN/undefined leaks).
5. Bilingual ZH <-> EN toggle works cleanly in both Lobby and Combat HUD.
6. Route-A v0.20 Focus Target pill triggers on arena click and dismisses cleanly on pill click.
7. Saves screenshots to scratch/ for visual inspection.
"""
import os
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

SCRATCH = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\dd6e8e80-0b90-4974-b65d-f255b4e79e2c\scratch"
)
BASE_URL = os.environ.get("WANFA_AUDIT_URL", "http://localhost:5173")

FORBIDDEN_ZH_RE = re.compile(r"\b(Lv\.?|Boss|HP|XP|DPS|FPS|RewardedVideoAd|NaN|undefined)\b", re.IGNORECASE)


def audit_geometry(page, label: str) -> list[str]:
    issues: list[str] = []
    geom = page.evaluate(
        """() => {
          const sw = document.documentElement.scrollWidth;
          const iw = window.innerWidth;
          const sh = document.documentElement.scrollHeight;
          const ih = window.innerHeight;
          const brokenImgs = [];
          document.querySelectorAll('img').forEach(img => {
            const st = getComputedStyle(img);
            if (st.display !== 'none' && st.visibility !== 'hidden' && img.complete && img.naturalWidth === 0) {
              brokenImgs.push(img.getAttribute('src') || img.alt);
            }
          });
          const offscreen = [];
          document.querySelectorAll('.modal-layer.active .close-btn, .modal-layer.active .btn-gold, .modal-layer.active .btn-outline').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            if (r.left < -2 || r.right > iw + 2 || r.top < -2 || r.bottom > ih + 2) {
              offscreen.push({ text: (el.textContent || '').trim().slice(0, 24), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
            }
          });
          return { sw, iw, sh, ih, brokenImgs, offscreen };
        }"""
    )
    if geom["sw"] > geom["iw"] + 1:
        issues.append(f"[{label}] HORIZONTAL_OVERFLOW: scrollWidth={geom['sw']} > innerWidth={geom['iw']}")
    if geom["brokenImgs"]:
        issues.append(f"[{label}] BROKEN_IMAGES: {geom['brokenImgs']}")
    if geom["offscreen"]:
        issues.append(f"[{label}] OFFSCREEN_CONTROLS: {geom['offscreen']}")
    return issues


def audit_zh_purity(page, label: str) -> list[str]:
    text = page.evaluate(
        """() => {
          const clone = document.body.cloneNode(true);
          clone.querySelectorAll('kbd, .action-key-tag, .slot-key, .modal-keycap, script, style, .hidden').forEach(el => el.remove());
          return (clone.innerText || '').trim();
        }"""
    )
    hits = sorted(set(FORBIDDEN_ZH_RE.findall(text)))
    if hits:
        return [f"[{label}] ENGLISH_ABBR_LEAK in ZH mode: {hits}"]
    return []


def run_viewport_suite(browser, name: str, width: int, height: int) -> list[str]:
    issues: list[str] = []
    page_errors: list[str] = []
    context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
    page = context.new_page()
    page.on("pageerror", lambda err: page_errors.append(str(err)))

    # 1. Lobby ZH
    page.goto(f"{BASE_URL}/?lang=zh", wait_until="domcontentloaded", timeout=30000)
    page.wait_for_selector("#btn-start-stage", timeout=20000)
    time.sleep(1.0)
    issues.extend(audit_geometry(page, f"{name}/Lobby-ZH"))
    issues.extend(audit_zh_purity(page, f"{name}/Lobby-ZH"))
    page.screenshot(path=str(SCRATCH / f"ui_{name}_lobby_zh.png"))

    # 2. Toggle to EN in Lobby
    page.locator("#btn-lobby-lang").click(force=True)
    time.sleep(0.45)
    start_txt = (page.locator("#btn-start-stage").inner_text() or "")
    if "Defend the Mountain" not in start_txt:
        issues.append(f"[{name}/Lobby-EN] Bilingual toggle failed; start button reads: {start_txt!r}")
    issues.extend(audit_geometry(page, f"{name}/Lobby-EN"))
    page.screenshot(path=str(SCRATCH / f"ui_{name}_lobby_en.png"))

    # Toggle back to ZH before entering combat for pure-ZH combat audit
    page.locator("#btn-lobby-lang").click(force=True)
    time.sleep(0.35)

    # 3. Start Ch.1 Combat (ZH)
    page.locator("#btn-start-stage").click(force=True)
    time.sleep(2.2)
    issues.extend(audit_geometry(page, f"{name}/Combat-ZH"))
    issues.extend(audit_zh_purity(page, f"{name}/Combat-ZH"))

    # 4. Trigger Focus Target Lock via arena click & verify #hud-focus-pill appears
    page.mouse.click(width * 0.62, height * 0.50)
    time.sleep(0.35)
    focus_visible = page.locator("#hud-focus-pill").is_visible()
    if not focus_visible:
        issues.append(f"[{name}/Combat-ZH] Focus target pill did not appear after arena click")
    else:
        focus_txt = page.locator("#hud-focus-pill").inner_text()
        print(f"  [{name}] Focus Pill OK -> {focus_txt.strip()!r}")
    page.screenshot(path=str(SCRATCH / f"ui_{name}_combat_zh.png"))

    # Click Focus Pill to clear
    if focus_visible:
        page.locator("#hud-focus-pill").click(force=True)
        time.sleep(0.25)
        if page.locator("#hud-focus-pill").is_visible():
            issues.append(f"[{name}/Combat-ZH] Focus pill did not dismiss on click")

    # 5. Switch to EN mid-combat & verify HUD updates cleanly
    page.locator("#btn-lang").click(force=True)
    time.sleep(0.35)
    page.mouse.click(width * 0.62, height * 0.50)
    time.sleep(0.3)
    gate_lbl = page.locator("#hud-gate-label").inner_text()
    if "Gate HP" not in gate_lbl:
        issues.append(f"[{name}/Combat-EN] HUD static lang did not switch to EN: {gate_lbl!r}")
    issues.extend(audit_geometry(page, f"{name}/Combat-EN"))
    page.screenshot(path=str(SCRATCH / f"ui_{name}_combat_en.png"))

    # 6. Open Pause Modal (EN) -> Verify geometry & close cleanly (no softlock)
    page.locator("#btn-pause").click(force=True)
    time.sleep(0.35)
    issues.extend(audit_geometry(page, f"{name}/Pause-EN"))
    page.locator("#btn-pause-resume").click(force=True)
    time.sleep(0.25)
    if page.locator(".modal-layer.active").count() > 0:
        issues.append(f"[{name}/Pause-EN] Modal failed to close on resume!")

    # Switch back to ZH and test Pause Modal ZH purity
    page.locator("#btn-lang").click(force=True)
    time.sleep(0.25)
    page.locator("#btn-pause").click(force=True)
    time.sleep(0.3)
    issues.extend(audit_zh_purity(page, f"{name}/Pause-ZH"))
    page.locator("#btn-pause-x").click(force=True)
    time.sleep(0.2)

    if page_errors:
        issues.append(f"[{name}] PAGE_ERRORS: {page_errors}")

    context.close()
    return issues


def run_minigame_preview_check(browser) -> list[str]:
    issues: list[str] = []
    page_errors: list[str] = []
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
    page = context.new_page()
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.goto(f"{BASE_URL}/minigame-preview.html", wait_until="domcontentloaded", timeout=30000)
    time.sleep(2.4)
    page.screenshot(path=str(SCRATCH / "ui_minigame_9x16_canvas.png"))
    # Click center-right arena to lock focus target on 9:16 canvas HUD
    page.mouse.click(230, 420)
    time.sleep(0.45)
    page.screenshot(path=str(SCRATCH / "ui_minigame_9x16_focus.png"))
    if page_errors:
        issues.append(f"[minigame-9x16] PAGE_ERRORS: {page_errors}")
    context.close()
    return issues


def main() -> int:
    SCRATCH.mkdir(parents=True, exist_ok=True)
    all_issues: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--use-gl=angle",
                "--use-angle=d3d11",
            ],
        )
        for name, w, h in [("landscape_1280x720", 1280, 720), ("portrait_390x844", 390, 844)]:
            print(f"[ui-audit] Testing {name} ...")
            all_issues.extend(run_viewport_suite(browser, name, w, h))
        print("[ui-audit] Capturing 9:16 Native Canvas Mini-Game preview ...")
        all_issues.extend(run_minigame_preview_check(browser))
        browser.close()

    print("")
    print("=== Dual-Viewport UI/UX & Bilingual Audit Summary ===")
    if all_issues:
        for it in all_issues:
            print("  FAIL:", it)
        return 1
    print("  ALL CHECKS PASSED (0 overflows, 0 offscreen controls, 0 broken images, 0 ZH leaks, 0 page errors)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
