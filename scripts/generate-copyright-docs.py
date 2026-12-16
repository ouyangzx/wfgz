#!/usr/bin/env python3
"""
《万法归宗游戏软件 V1.0》中国版权保护中心（CPCC）免费软著鉴别材料自动化生成脚本

生成交付件（输出至 docs/copyright/）：
1. 01_万法归宗游戏软件_V1.0_源程序鉴别材料_60页.pdf
   - 严格遵循 CPCC 规范：A4 纵向、无封面目录、连续前 30 页 + 连续后 30 页 = 60 页
   - 每页严格 50 行纯有效源码（去空行、去水注释、去 Emoji 乱码字符、防超宽截断）
   - 统一页眉「万法归宗游戏软件 V1.0」+ 右上角连续页码 1~60
   - 第 1 页从主入口开头开始，第 60 页在真实程序闭合语句自然结束
2. 02_万法归宗游戏软件_V1.0_用户操作说明书.pdf
   - 统一页眉「万法归宗游戏软件 V1.0」+ 右上角连续页码
   - 全中文纯 IAA 合规表述（零内购/充值词、零旧项目残留），纯文字页每页 >= 32 行，配实装视觉图鉴插图
3. copyright_meta_summary.txt
   - 统计项目总文件数、总代码行数与纯业务可执行代码行数，供官网「源程序量」栏直接照填
"""

from __future__ import annotations

import io
import os
import re
import sys
import unicodedata
from pathlib import Path
from typing import Iterable, List, Tuple

import fitz  # PyMuPDF
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
OUT_DIR = ROOT / "docs" / "copyright"

SOFTWARE_NAME = "万法归宗游戏软件"
SOFTWARE_VERSION = "V1.0"
HEADER_TEXT = f"{SOFTWARE_NAME} {SOFTWARE_VERSION}"

# A4 dimensions in PostScript points (72 dpi)
A4_W = 595.28
A4_H = 841.89

# Windows built-in CJK fonts
FONT_SIMSUN = Path(r"C:\Windows\Fonts\simsun.ttc")
FONT_MSYH = Path(r"C:\Windows\Fonts\msyh.ttc")
FONT_MSYH_BOLD = Path(r"C:\Windows\Fonts\msyhbd.ttc")

# Forbidden tokens that must NEVER leak into Pure-IAA copyright materials
FORBIDDEN_TOKENS = [
    "深夜打包铺",
    "midnight-pack",
    "首充",
    "月卡",
    "战令",
    "成长基金",
    "永久免广",
    "HYBRID_IAP_SKUS",
    "iap_click",
    "iap_success",
    "priceCny",
    "requestMidasPayment",
    "tt.pay",
    "sku_",
]

# Ordered front modules (starts from true native entry -> platform -> core engine algorithms)
FRONT_FILES = [
    "src/main-minigame.ts",
    "src/platform/wxAdapter.ts",
    "src/platform/minigame.ts",
    "src/platform/analytics.ts",
    "src/xianxia/core/sectMeta.ts",
    "src/xianxia/core/elementalField.ts",
    "src/xianxia/core/spatialGrid.ts",
    "src/xianxia/core/causalScheduler.ts",
    "src/xianxia/core/dantianCircuit.ts",
    "src/xianxia/core/vfxBudgetDirector.ts",
    "src/xianxia/core/balanceFormulas.ts",
    "src/xianxia/core/autoPilot.ts",
]

# Ordered back modules (ends naturally at real closing statement of src/xianxia/audio.ts)
BACK_FILES = [
    "src/xianxia/dao/daoBalance.ts",
    "src/xianxia/dao/daoEngine.ts",
    "src/xianxia/meta/runes.ts",
    "src/xianxia/meta/staminaPatrol.ts",
    "src/xianxia/meta/progression.ts",
    "src/xianxia/uiCanvas/CanvasUiManager.ts",
    "src/xianxia/audio.ts",
]


def strip_emoji_and_control(text: str) -> str:
    """Remove astral emoji / variation selectors that render as tofu boxes in SimSun/MSYH."""
    cleaned: List[str] = []
    for ch in text:
        cp = ord(ch)
        if cp == 0xFE0F or cp == 0xFE0E or cp == 0x200D:
            continue
        if cp >= 0x1F000:
            continue
        # Remove dingbats / misc symbols that SimSun often lacks (except standard CJK punct & common math)
        if 0x2600 <= cp <= 0x27BF:
            continue
        if cp < 32 and ch not in ("\t",):
            continue
        cleaned.append("  " if ch == "\t" else ch)
    return "".join(cleaned)


def visual_width(text: str) -> int:
    w = 0
    for ch in text:
        ea = unicodedata.east_asian_width(ch)
        w += 2 if ea in ("W", "F") else 1
    return w


def wrap_code_line(line: str, max_cols: int = 86) -> List[str]:
    """Soft-wrap overly long code lines cleanly without clipping right margins."""
    if visual_width(line) <= max_cols:
        return [line]
    indent_len = len(line) - len(line.lstrip(" "))
    cont_indent = " " * min(indent_len + 2, 12)
    chunks: List[str] = []
    cur = line
    first = True
    while visual_width(cur) > max_cols:
        limit = max_cols if first else max_cols - len(cont_indent)
        acc = 0
        cut = 0
        best_break = -1
        for idx, ch in enumerate(cur):
            cw = 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
            if acc + cw > limit:
                break
            acc += cw
            cut = idx + 1
            if ch in (" ", ",", ";", "(", ")", "{", "}", "|", "&", "+", ":", "/"):
                best_break = idx + 1
        split_at = best_break if best_break >= max(16, cut // 2) else max(1, cut)
        part = cur[:split_at].rstrip()
        if not first:
            part = cont_indent + part.lstrip()
        chunks.append(part)
        cur = cur[split_at:].lstrip()
        first = False
        if not cur:
            break
    if cur:
        chunks.append((cont_indent + cur) if not first else cur)
    return [c for c in chunks if c.strip()]


def extract_clean_code_lines(rel_paths: Iterable[str]) -> List[str]:
    """Extract executable TypeScript code lines (no blank lines, no comment blocks, no forbidden tokens)."""
    out: List[str] = []
    for rel in rel_paths:
        path = ROOT / rel
        if not path.exists():
            raise FileNotFoundError(f"Missing source file: {rel}")
        raw_text = path.read_text(encoding="utf-8")
        # Remove multi-line /* ... */ comments while preserving string literals safely enough for TS source
        in_block_comment = False
        for raw_line in raw_text.splitlines():
            s = raw_line.strip()
            if in_block_comment:
                if "*/" in s:
                    in_block_comment = False
                    after = s.split("*/", 1)[1].strip()
                    if not after:
                        continue
                    s = after
                else:
                    continue
            if s.startswith("/*"):
                if "*/" not in s:
                    in_block_comment = True
                continue
            if not s or s.startswith("//") or s.startswith("*"):
                continue
            # Drop forbidden tokens line if any dormant type signature exists
            if any(tok in raw_line for tok in FORBIDDEN_TOKENS):
                continue
            # Strip trailing inline // comment if outside quotes (simple heuristic)
            cleaned = strip_emoji_and_control(raw_line.rstrip())
            if not cleaned.strip():
                continue
            # Normalize multiple spaces inside string after emoji removal
            cleaned = re.sub(r"'  +", "' ", cleaned)
            cleaned = re.sub(r"`  +", "` ", cleaned)
            for wrapped in wrap_code_line(cleaned, max_cols=86):
                if wrapped.strip():
                    out.append(wrapped)
    return out


def count_project_loc() -> Tuple[int, int, int]:
    """Return (ts_file_count, total_non_empty_lines, pure_executable_lines)."""
    ts_files = sorted(SRC_DIR.rglob("*.ts"))
    non_empty = 0
    exec_lines = 0
    for f in ts_files:
        in_block = False
        for line in f.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s:
                non_empty += 1
            if in_block:
                if "*/" in s:
                    in_block = False
                continue
            if s.startswith("/*"):
                if "*/" not in s:
                    in_block = True
                continue
            if not s or s.startswith("//") or s.startswith("*"):
                continue
            exec_lines += 1
    return len(ts_files), non_empty, exec_lines


def draw_cpcc_header(page: fitz.Page, page_num: int, font_name: str, font_file: str) -> None:
    """Draw official CPCC header: Software Name + Version (left) & Page Number (top-right)."""
    page.insert_text(
        fitz.Point(48, 34),
        HEADER_TEXT,
        fontname=font_name,
        fontfile=font_file,
        fontsize=9.5,
        color=(0.15, 0.15, 0.15),
    )
    pg_str = str(page_num)
    # Right-align page number at x = A4_W - 48
    tw = fitz.get_text_length(pg_str, fontname="helv", fontsize=9.5)
    page.insert_text(
        fitz.Point(A4_W - 48 - tw, 34),
        pg_str,
        fontname="helv",
        fontsize=9.5,
        color=(0.15, 0.15, 0.15),
    )
    page.draw_line(
        fitz.Point(48, 42),
        fitz.Point(A4_W - 48, 42),
        color=(0.45, 0.45, 0.45),
        width=0.6,
    )


def generate_source_code_pdf(out_path: Path) -> Tuple[int, int, str, str]:
    """Generate exact 60-page CPCC source code PDF (50 lines/page, front 30 + back 30)."""
    front_all = extract_clean_code_lines(FRONT_FILES)
    back_all = extract_clean_code_lines(BACK_FILES)

    lines_per_page = 50
    half_lines = 30 * lines_per_page  # 1500
    if len(front_all) < half_lines:
        raise RuntimeError(f"Front code lines insufficient: {len(front_all)} < {half_lines}")
    if len(back_all) < half_lines:
        raise RuntimeError(f"Back code lines insufficient: {len(back_all)} < {half_lines}")

    front_1500 = front_all[:half_lines]
    back_1500 = back_all[-half_lines:]
    all_3000 = front_1500 + back_1500

    # Verify zero forbidden tokens
    joined = "\n".join(all_3000)
    for tok in FORBIDDEN_TOKENS:
        if tok in joined:
            raise RuntimeError(f"Forbidden token leaked into source PDF: {tok}")

    doc = fitz.open()
    font_file = str(FONT_SIMSUN)
    font_name = "simsun"

    y_start = 62.0
    line_h = 14.7
    font_size = 8.6

    for page_idx in range(60):
        page = doc.new_page(width=A4_W, height=A4_H)
        draw_cpcc_header(page, page_idx + 1, font_name, font_file)
        chunk = all_3000[page_idx * lines_per_page : (page_idx + 1) * lines_per_page]
        for row_idx, line in enumerate(chunk):
            y = y_start + row_idx * line_h
            page.insert_text(
                fitz.Point(48, y),
                line,
                fontname=font_name,
                fontfile=font_file,
                fontsize=font_size,
                color=(0.08, 0.08, 0.08),
            )

    doc.save(out_path, deflate=True, garbage=3)
    doc.close()
    return 60, len(all_3000), all_3000[0], all_3000[-1]


def build_showcase_plate_bytes(kind: str) -> bytes | None:
    """Compose crisp dark-jade labeled preview plates from actual game assets for the manual."""
    assets_ui = ROOT / "public" / "assets" / "ui"
    assets_sp = ROOT / "public" / "assets" / "sprites"

    if kind == "splash":
        p_splash = assets_ui / "splash_keyart_9x16.webp"
        p_logo = assets_ui / "title_logo_wanfa.webp"
        if not p_splash.exists():
            return None
        bg = Image.open(p_splash).convert("RGBA")
        canvas = Image.new("RGBA", (960, 420), (11, 24, 32, 255))
        # Left portrait card: splash keyart
        thumb = bg.copy()
        thumb.thumbnail((220, 380), Image.Resampling.LANCZOS)
        canvas.paste(thumb, (60, (420 - thumb.height) // 2), thumb)
        # Right title logo + hero sprite
        if p_logo.exists():
            logo = Image.open(p_logo).convert("RGBA")
            logo.thumbnail((420, 160), Image.Resampling.LANCZOS)
            canvas.paste(logo, (360, 46), logo)
        p_hero = assets_sp / "hero_sword_immortal.png"
        if p_hero.exists():
            hero = Image.open(p_hero).convert("RGBA")
            hero.thumbnail((200, 200), Image.Resampling.LANCZOS)
            canvas.paste(hero, (470, 205), hero)
        buf = io.BytesIO()
        canvas.convert("RGB").save(buf, format="JPEG", quality=88)
        return buf.getvalue()

    if kind == "combat_units":
        p_minions = assets_sp / "minions_atlas.png"
        p_towers = assets_sp / "towers_atlas.png"
        if not p_minions.exists():
            return None
        canvas = Image.new("RGBA", (960, 380), (13, 27, 36, 255))
        m_img = Image.open(p_minions).convert("RGBA")
        m_img.thumbnail((540, 300), Image.Resampling.LANCZOS)
        canvas.paste(m_img, (36, (380 - m_img.height) // 2), m_img)
        if p_towers.exists():
            t_img = Image.open(p_towers).convert("RGBA")
            t_img.thumbnail((310, 310), Image.Resampling.LANCZOS)
            canvas.paste(t_img, (615, (380 - t_img.height) // 2), t_img)
        buf = io.BytesIO()
        canvas.convert("RGB").save(buf, format="JPEG", quality=88)
        return buf.getvalue()

    if kind == "bosses":
        boss_files = [
            "boss_flame_lord.png",
            "boss_ancient_treant.png",
            "boss_iron_golem.png",
            "boss_abyss_dragon.png",
        ]
        imgs = []
        for bf in boss_files:
            p = assets_sp / bf
            if p.exists():
                im = Image.open(p).convert("RGBA")
                im.thumbnail((210, 210), Image.Resampling.LANCZOS)
                imgs.append(im)
        if not imgs:
            return None
        canvas = Image.new("RGBA", (960, 260), (15, 23, 34, 255))
        draw = ImageDraw.Draw(canvas)
        step = 960 // len(imgs)
        for idx, im in enumerate(imgs):
            cx = idx * step + step // 2
            x0 = cx - im.width // 2
            y0 = (260 - im.height) // 2
            draw.rounded_rectangle([idx * step + 14, 14, (idx + 1) * step - 14, 246], radius=12, outline=(72, 130, 150, 180), width=2)
            canvas.paste(im, (x0, y0), im)
        buf = io.BytesIO()
        canvas.convert("RGB").save(buf, format="JPEG", quality=88)
        return buf.getvalue()

    return None


NO_START_CHARS = set("，。、；：！？）》】」”’,.!?;:)]}%")
NO_END_CHARS = set("（《【「“‘([")


def wrap_prose(text: str, max_cols: int = 74) -> List[str]:
    """Wrap Chinese/English prose cleanly with CJK kinsoku (no orphan punctuation or split numbers)."""
    lines: List[str] = []
    for raw_para in text.split("\n"):
        if not raw_para.strip():
            lines.append("")
            continue
        cur = raw_para
        while visual_width(cur) > max_cols:
            acc = 0
            cut = 0
            for idx, ch in enumerate(cur):
                cw = 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
                if acc + cw > max_cols:
                    break
                acc += cw
                cut = idx + 1
            cut = max(1, cut)
            # Pull back if next char is forbidden at line start or we split an ASCII word/number
            while cut > 8 and cut < len(cur) and (
                cur[cut] in NO_START_CHARS
                or cur[cut - 1] in NO_END_CHARS
                or (cur[cut - 1].isascii() and cur[cut - 1].isalnum() and cur[cut].isascii() and cur[cut].isalnum())
            ):
                cut -= 1
            # If the remaining tail is just 1-2 punctuation chars, absorb it on current line
            if len(cur) - cut <= 2 and all(c in NO_START_CHARS for c in cur[cut:]):
                cut = len(cur)
            lines.append(cur[:cut])
            cur = cur[cut:]
        if cur:
            lines.append(cur)
    return lines


def generate_user_manual_pdf(out_path: Path, loc_exec: int) -> int:
    """Generate clean, CPCC-compliant Chinese User Operation Manual PDF (>= 32 lines per text page)."""
    sections: List[Tuple[str, List[Tuple[str, str]]]] = [
        (
            "第一章 软件概述",
            [
                ("h2", "1.1 软件定位与设计目标"),
                (
                    "p",
                    f"《{SOFTWARE_NAME}》（简称“万法归宗”，版本号：{SOFTWARE_VERSION}）是一款面向移动小游戏平台与现代 Web 浏览器环境的 3D 国潮修仙题材策略塔防与肉鸽构筑娱乐软件。本软件围绕“低包体快开、单手轻操作、强策略构筑与高帧率视觉呈现”四大核心工程目标设计，在单人独立研发条件下实现了完整的主线防守关卡、五行场域元素反应、多分支技能进化、组合式道印创法以及长线局外养成体系。",
                ),
                (
                    "p",
                    "软件采用全免费游玩与激励视频互动体验架构，专注纯休闲策略娱乐体验。用户在单手操作即可完成日常割草防守的同时，可通过局内三选一词条构筑、大妖属性克制与元素连锁反应获得丰富的策略正反馈。",
                ),
                ("h2", "1.2 适用范围与运行环境"),
                (
                    "p",
                    "一、硬件环境要求：移动端需配备支持 WebGL2 硬件加速的智能手机（Android 或 iOS 系统），运行内存 4GB 及以上；桌面端需配备支持 WebGL2 的主流个人计算机，CPU 主频 2.4GHz 及以上，内存 8GB 及以上。",
                ),
                (
                    "p",
                    "二、软件支撑环境：兼容微信小游戏基础库 3.0 及以上运行环境、抖音小游戏宿主环境，以及支持 WebGL2 与 HTML5 Canvas2D 标准的桌面与移动现代浏览器（如 Chrome、Edge、Safari 等）。",
                ),
                (
                    "p",
                    f"三、软件架构指标：软件基于 TypeScript 与 Three.js WebGL2 渲染管线构建，核心有效业务源码量超过 {loc_exec:,} 行。通过首包精简与按需分包加载技术，原生小游戏主包体积控制在 2MB 以内（远低于 4MB 平台上限），高精特效贴图与高阶大妖资源分置于独立分包中静默加载，保障弱网环境下的快速冷启动。",
                ),
                ("h2", "1.3 核心技术与架构特点"),
                (
                    "p",
                    "1. 零 DOM 原生 Canvas2D 交互层：小游戏版本彻底剥离浏览器 DOM 依赖，在单一 WebGL 主画布之上正交合成 Canvas2D 界面层，原生适配 9:16 竖屏安全区与顶部胶囊避让规范，消除跨平台布局差异。",
                ),
                (
                    "p",
                    "2. 288 格零垃圾回收（Zero-GC）七行灵脉场域：战场地面被离散为 24×12 网格，底层采用定长 TypedArray 连续内存与双 RGBA DataTexture 实时驱动 GPU 着色器，在单 DrawCall 内实时表现冰霜、火海、雷纹、毒瘴、金剑意、土岩裂与虚空涟漪七系交互。",
                ),
                (
                    "p",
                    "3. 空间哈希碰撞与三档画质自适应：针对同屏数百只妖魔与数百道飞剑的高密度弹幕计算，内置零分配 Int16Array 空间哈希网格将碰撞查询降至 O(1) 均摊复杂度，并内置高画质、流畅、省电三档动态降级导演，在低端安卓设备上仍可维持稳定帧率。",
                ),
                ("img", "splash|图 1-1 万法归宗游戏软件 V1.0 开屏立绘、楷体标识与剑仙主角视觉示意"),
            ],
        ),
        (
            "第二章 启动流程与隐私合规引导",
            [
                ("h2", "2.1 首次启动与零大厅直入体验"),
                (
                    "p",
                    "用户通过微信小游戏、抖音小游戏入口或浏览器地址打开本软件后，系统按以下流程完成初始化：",
                ),
                (
                    "p",
                    "步骤一（环境检测与适配层挂载）：入口模块自动探测宿主环境（微信、抖音或 Web 浏览器），锁定唯一主屏幕渲染画布，并校验 WebGL2 渲染上下文。若检测到设备基础库过旧不支持 WebGL2，软件将在屏幕中央呈现友好升级提示而不发生白屏闪退。",
                ),
                (
                    "p",
                    "步骤二（开屏视觉与后台静默分包）：软件短暂展示 9:16 国潮剑仙闪屏与标题徽标，同时在后台非阻塞调用平台分包加载接口拉取特效 PBR 贴图包与高阶大妖立绘包。用户进入战斗或大厅后，系统立即释放开屏大图显存以降低内存峰值。",
                ),
                (
                    "p",
                    "步骤三（首局无缝开战）：对于首次运行本软件的新用户（历史局数为 0），系统跳过繁琐的多层大厅界面，直接进入第一章「青云山门·聚灵启蒙」实战教学，首场免消耗灵气，让用户在 5 秒内立即感受御剑斩妖与五行反应的核心玩法。",
                ),
                ("h2", "2.2 隐私保护与用户协议说明"),
                (
                    "p",
                    "软件严格遵循国家个人信息保护法规与小游戏平台隐私规范。玩家存档数据默认保存在本地沙盒存储空间（如微信本地缓存或浏览器本地存储），软件不收集与游戏运行无关的通讯录、相册、精准定位等敏感权限。在大厅与暂停设置界面均提供「隐私保护指引」入口，点击即可调起宿主平台官方隐私协议页或查阅本地条款说明。",
                ),
                ("h2", "2.3 后台切出、音频保护与异常恢复"),
                (
                    "p",
                    "当玩家在战斗中接听电话、切换微信聊天窗口或触发激励视频播放时，软件自动监听平台生命周期事件：立刻暂停战斗计时、清空未松开触控状态、挂起 WebGL 渲染循环并静音挂起 WebAudio 音频上下文；待玩家返回前台或关闭视频后，软件自动恢复画面渲染与音频引擎，并保持暂停弹窗状态防止玩家后台掉血。",
                ),
            ],
        ),
        (
            "第三章 主界面大厅与功能导航",
            [
                ("h2", "3.1 9:16 竖屏安全区布局设计"),
                (
                    "p",
                    "当用户完成首局试炼或再次登录软件时，将进入实时 3D 青云庭院主大厅。界面针对竖屏单手持握习惯设计，所有顶部资源栏自动读取设备状态栏安全高度与平台右上角胶囊按钮边界，底部操作栏避让全面屏手势黑条，确保任意尺寸机型均无遮挡、无文字截断。",
                ),
                ("h2", "3.2 主大厅核心功能模块说明"),
                (
                    "p",
                    "1. 顶部资源与状态栏：实时显示当前修士境界名称、灵气值（上限 30 点，每 6 分钟自然回复 1 点）、灵石储备与当前综合战力评分。点击灵气胶囊可快速查看回复倒计时或通过激励互动补充灵气。",
                ),
                (
                    "p",
                    "2. 中央章节切换器：支持在已解锁的六重秘境、三十个主线章节间左右切换，清晰展示当前章节主题、守关大妖名号、推荐战力对比评级（碾压速通 / 稳妥破境 / 克制可胜 / 高压越级）以及首通灵石与图纸奖励预览。",
                ),
                (
                    "p",
                    "3. 洞府闭关挂机气泡：主大厅常驻离线修炼收益入口，按已通关最高主线章节实时累积灵石与道纹碎片（最高累积 12 小时）。点击可一键收取离线收益，或触发「快速闭关」立即结算 4 小时修炼产出。",
                ),
                (
                    "p",
                    "4. 底部核心导航操作区：正中为醒目「镇守山门」出战按钮，两侧分布「战备强化」（含宗门心法、法宝槽位、灵脉道纹与护法灵兽）、「道印创法台」（自创本命神通）、「七日飞升礼」及「山海万法图鉴」快捷入口，具备精准红点提示，无虚假幽灵红点。",
                ),
            ],
        ),
        (
            "第四章 核心战斗玩法与单手交互指南",
            [
                ("h2", "4.1 站桩镇山与自动施法节奏"),
                (
                    "p",
                    "进入战斗后，剑仙主角镇守山门八卦高台，锁定俯视固定镜头以杜绝移动晕屏。主角与护山大阵共享统一气血条，屏幕上方实时显示当前波次（常规主线共 5 波）、大妖预警进度与击杀数。已解封的法术槽位按各自调息周期自动索敌施放，击杀妖魔掉落的经验晶核自动全局磁吸，降低操作疲劳。",
                ),
                ("h2", "4.2 单手四大主动策略操作"),
                (
                    "p",
                    "1. 点选集火锁定：单指轻触战场上的任意大妖、精英怪或地面坐标，即刻在目标脚下生成 3D 金色集火准星，引导本命飞剑与指向性神通在数秒内优先倾泻火力，实现精准破盾与点杀威胁目标。",
                ),
                (
                    "p",
                    "2. 灵识引渡奇遇：战场周期刷新「聚灵阵眼」「灵泉」「仙宝灵匣」与「寻宝妖童」等随机奇遇目标，单指点击即可释放灵识连线快速引渡收取，获得免费强化抽卡、大招充能或全场增益。",
                ),
                (
                    "p",
                    "3. 长按拖拽灵塔落子：当拥有奇门灵塔充能次数时，长按底部灵塔按键并拖拽至战场空地，地面实时显示 3D 灵塔半透明落点虚影与攻击范围环，松手即刻落子布阵。支持在引雷塔、寒冰坛、剑残碑、聚灵阵四类灵塔间随时切换，多座灵塔同时在场时将激活高额激光光栅连线。",
                ),
                (
                    "p",
                    "4. 剑意破招与太极剑心大招：当守关大妖蓄力释放红色预警范围技时，点击右下角「剑意破招」按键可斩出定点书法剑波触发极限反斩，大幅削减大妖护盾并进入短暂攻速爆发；斩妖、因果反应与引渡奇遇均可为「太极剑心」蓄能，蓄满 100% 后一键释放万剑天雨清屏并进入剑仙真身状态。",
                ),
                ("img", "combat_units|图 4-1 山海经八大战术妖众图集与四大奇门灵塔资产示意图"),
            ],
        ),
        (
            "第五章 技能演化、五行灵脉场与丹田周天",
            [
                ("h2", "5.1 局内四层技能晋升与大道分歧"),
                (
                    "p",
                    "每局战斗开局仅解封基础剑诀，随着经验升级弹出三选一神通强化卡片，引导玩家在 4 分钟单局内经历从弱到强的爆发成长曲线：",
                ),
                (
                    "p",
                    "1. 破封与基础成长（一至二级）：逐步解锁玄冰龙、八卦火域、九霄雷链等核心法术槽位，建立基础清怪与控场能力。",
                ),
                (
                    "p",
                    "2. 大道分歧互斥进化（三级）：任意核心法术升至三级时，弹出互斥二选一分支卡片（例如剑诀分化为高穿透追踪流或密集扇形剑雨流），玩家须结合当前关卡词缀与大妖弱点做策略取舍。",
                ),
                (
                    "p",
                    "3. 因果铸印与合道超武（四至五级及以上）：高阶升级可解锁元素附魔印记；当两门相契合的核心法术同时达成前置条件，将触发「双法合体超武」（如焚天诛仙剑阵、九霄极导天狱、寒霜诛仙剑域、浑天星轨大阵），视觉与伤害实现质变跃升。",
                ),
                ("h2", "5.2 288 格七行灵脉场域与三轨因果反应"),
                (
                    "p",
                    "战场中不同法术落地后会在对应网格写入元素灵脉状态，并与其他技能实时产生三类底层化学反应：",
                ),
                (
                    "p",
                    "1. 弹道穿场附魔：本命飞剑穿过火域自动淬炼为烈焰剑气，穿过冰河自动凝结玄冰剑气，虚空黑洞靠近火域吞噬烈焰引发星炎超新星爆发。",
                ),
                (
                    "p",
                    "2. 三轨元素反应：冰与火交汇触发「极温蒸爆」高额瞬伤；冰与雷交汇通过网格广度优先传导触发全域「极寒超导」连锁电击；火与雷交汇触发「雷火天劫」范围轰炸；水与木交汇催生「青木灵丹」，再经火雷引爆形成二次核爆。",
                ),
                (
                    "p",
                    "3. 五行相生循环：完整实装木生火、火生土、土生金、金生水、水生木五条相生增益链路，连续触发不同反应可叠加高达 50 层的因果连击数，并逐档点亮全屏天道异象增益。",
                ),
                ("h2", "5.3 丹田周天回路热切换"),
                (
                    "p",
                    "软件内置四套可一键轮切的丹田周天回路（焚天剑火周天、冰雷极导周天、五行相生大周天、归墟镇岳周天）。不同回路会动态改写多跳因果链衰减系数、对应元素增伤比例及大周天蓄满爆发效果，玩家可在图鉴中预装配，亦可在战中左上角周天胶囊一键切换以应对不同波次妖潮。",
                ),
            ],
        ),
        (
            "第六章 组合式道印创法与藏经阁系统",
            [
                ("h2", "6.1 三印合铸机制（安全零门槛创法）"),
                (
                    "p",
                    "为兼顾高自由度构筑乐趣与小游戏内容合规安全，本软件内置「道印创法台」模块。用户无需复杂输入，只需在「元素灵印」（金、木、水、火、土、雷、虚）、「神通形态印」（剑雨、游龙、火涡、雷链、陨印、黑洞、灵塔、剑域等）与「大道真意印」（追踪连斩、命中分裂、连环尸爆、暴击引雷、终结剑环等）三大印池中自由组合三枚道印，即可实时编译出专属自定义神通。",
                ),
                ("h2", "6.2 数值预算平衡与保底鉴定"),
                (
                    "p",
                    "每门自创神通在编译生成时，均会经过内置 DPS 预算平衡引擎自动校准基础伤害、冷却时间、作用半径与穿透次数，防止极端数值破坏关卡体验。同时系统依据印记协同度与累计开炉保底计数评定品阶（玄阶上品、地阶极品、天阶神通、鸿蒙仙法、创世大道），并赋予专属道号与因果评语。",
                ),
                ("h2", "6.3 藏经阁三向炼化与本命携带"),
                (
                    "p",
                    "自创神通自动收录至「藏经阁」。玩家可将最满意的一门神通设为「本命神通」，进入任意关卡后必定优先解封；对于多余神通，系统提供三向炼化功能：保级改换本命、同类吞噬升星（一星至五星解锁专属铭文词条）或炼化为魂核灌注强化基础法术槽位，形成长期收集与迭代动力。",
                ),
            ],
        ),
        (
            "第七章 局外成长、图鉴与留存闭环",
            [
                ("h2", "7.1 宗门道场六大永久心法"),
                (
                    "p",
                    "通关或结算获得的灵石可在「宗门道场」永久提升六大基础心法（剑元淬体、护山金阵、灵脉通玄、五行共鸣、奇门藏塔、悟道灵根），每项心法最高可修至三十重，伴随大境界突破持续放大全局战力底盘与开局灵塔、免费重随等核心便利属性。",
                ),
                ("h2", "7.2 本命法宝与灵脉道纹体系"),
                (
                    "p",
                    "玩家拥有飞剑、道袍、玉佩、阵盘、灵履、道冠六大法宝部位，强化等级绑定部位槽位无损继承。每件法宝可镶嵌多枚「灵脉道纹」，道纹分为蓝、紫、橙、红、至尊五阶，支持同部位同阶五合一升阶及词条洗炼。道纹库包含护山玄盾（前数次受击免疫）、天道斩杀、因果暴百、玄冰蚀骨等机制型质变词条，所有抽取与合成概率均在界面清晰公示。",
                ),
                ("h2", "7.3 护法灵兽与四象羁绊"),
                (
                    "p",
                    "软件提供玄冰白虎、九霄雷鹏、焚天朱雀、青木玄龟四尊护法灵兽，支持一名主战灵兽与两名助阵灵兽布阵。主战灵兽在 3D 战场中环绕山门飞行并周期释放专属辅助技（铺冰破盾、紫雷锁敌、火羽回血、播撒灵丹），集齐多只灵兽可激活双兽镇山、三灵齐鸣、四象归宗全局羁绊。",
                ),
                ("h2", "7.4 七日飞升礼与山海万法图鉴"),
                (
                    "p",
                    "新用户连续七日登录可逐日领取灵石、高阶道纹箱、灵兽祈愿符与天阶自创神通体验奖励；「山海万法图鉴」完整记录已解锁的仙法演化、山海妖众与九尊神话大妖、五行因果反应及灵塔誓约，首次收录任意新词条均可领取灵石奖励，激励玩家探索多样化构筑流派。",
                ),
            ],
        ),
        (
            "第八章 六重秘境关卡、大妖破盾与试炼模式",
            [
                ("h2", "8.1 六重秘境三十章主线结构"),
                (
                    "p",
                    "主线关卡划分为六大主题秘境共三十章，每个大区拥有独特的环境地形机关与生态妖潮配比：",
                ),
                (
                    "p",
                    "1. 青云山门（第 1–5 章）：温和灵脉入门期，前 3 章保障顺滑割草体验，第 4 章焚天炎魔作为首个温和卡点引导玩家体验属性克制与强化破局。",
                ),
                (
                    "p",
                    "2. 赤焰熔谷（第 6–10 章）：地面周期裂开地火裂隙，玩家可借火为飞剑附魔或喂养黑洞触发超新星，第 10 章双王压境为首个大里程碑。",
                ),
                (
                    "p",
                    "3. 沧溟寒渊（第 11–15 章）：极寒罡风凝结导电冰河，引导玩家构筑冰雷极导清屏阵型。",
                ),
                (
                    "p",
                    "4. 万毒灵森（第 16–20 章）：古林弥漫毒木灵瘴，以水凝丹、以火焚毒可化敌方瘴气为我方连环爆弹。",
                ),
                (
                    "p",
                    "5. 九幽剑冢（第 21–25 章）：古剑碑鸣降下无主剑雨，重点考验重甲破防与极限闪避破招。",
                ),
                (
                    "p",
                    "6. 混沌归墟（第 26–30 章）：天劫紫雷周期劈落，直面全山海精锐混编与昼夜动态弱点终极妖神烛阴。",
                ),
                ("h2", "8.2 山海经大妖护盾与破局彩蛋"),
                (
                    "p",
                    "软件取材《山海经》塑造了焚天炎魔、幽冥古树王、玄铁石傀、沧溟蛟龙、剑冢魔君、吞天饕餮、九首相柳、青丘九尾天狐、衔烛烛阴九尊大妖。大妖登场自带元素护盾并在半血触发狂暴二阶段，玩家使用克制元素或精准破招可击碎护盾使其进入易伤虚弱期，并可触发专属破局彩蛋机制。",
                ),
                ("h2", "8.3 四大日常试炼模式"),
                (
                    "p",
                    "除主线推进外，软件内置「灵脉矿洞」（90 秒限时纯割草刷灵石）、「妖王试炼」（120 秒单体输出冲刺）、「通天剑塔」（逐层精英攀塔与一键扫荡）以及「天劫周赛」（全服固定随机种子公平竞速）四大试炼玩法，满足日常碎片化游玩与长线成长需求。",
                ),
                ("img", "bosses|图 8-1 五行与山海神话守关大妖核心视觉立绘示意"),
            ],
        ),
        (
            "第九章 激励互动、性能调优与常见问题排查",
            [
                ("h2", "9.1 纯免费激励视频互动说明"),
                (
                    "p",
                    "本软件坚持零强制弹窗插屏原则，所有激励视频入口均由用户自主点击触发，并设置合理每日上限以保障游戏体验，主要包括：局内山门失守满血复活、三选一升级「我全都要」或刷新、大妖战临阵借用克制神通、本局二倍速开启、结算灵石翻倍、快速闭关领取、灵气补充、每日免费道纹与灵兽祈愿以及当日累计观看进度条赐福奖励。所有功能均具备无广告正常通关路径。",
                ),
                ("h2", "9.2 三档画质切换与低端机稳帧机制"),
                (
                    "p",
                    "软件右上角设置与性能面板支持随时切换「高画质」「流畅」「省电」三档渲染预设：原生移动小游戏首次启动默认启用「流畅」档以平衡画质与发热；同时内置内存预警监听与帧耗时预算导演（VfxBudgetDirector），当系统收到平台低内存告警或检测到持续高帧耗时时，自动触发垃圾回收并温和收缩粒子密度与同屏重型特效上限，防止低端机闪退。",
                ),
                ("h2", "9.3 常见问题排查与维护指引"),
                (
                    "p",
                    "问题一：旧机型首次打开提示需要升级微信或抖音客户端。处理方法：本软件依赖 WebGL2 实时渲染特性，将宿主 App 更新至最新版本并确保系统 WebView 组件正常即可畅玩。",
                ),
                (
                    "p",
                    "问题二：弱网环境下部分高阶贴图短暂呈现简约占位形态。处理方法：软件采用主包快开加分包静默拉取策略，待后台分包下载完成后贴图会自动平滑升级，无需重启游戏；若网络断开可在恢复网络后重新进入关卡。",
                ),
                (
                    "p",
                    "问题三：切换后台或接听电话返回后界面处于暂停状态。处理方法：此为软件内置防后台扣血保护机制，轻点暂停弹窗中的「继续镇守」即可无缝恢复当前波次战斗与音效。",
                ),
                (
                    "p",
                    "问题四：低配手机长时间游玩发热或轻微掉帧。处理方法：打开右上角设置面板切换为「省电」画质档位，软件将自动关闭高耗片段特效并收紧同屏渲染负载，显著降低设备功耗并保持操作跟手流畅。",
                ),
            ],
        ),
    ]

    doc = fitz.open()
    font_reg = str(FONT_MSYH)
    font_bold = str(FONT_MSYH_BOLD)

    margin_x = 54.0
    content_top = 66.0
    content_bottom = A4_H - 56.0
    page_num = 0
    page: fitz.Page | None = None
    y = content_top

    def new_manual_page() -> Tuple[fitz.Page, float]:
        nonlocal page_num
        page_num += 1
        p = doc.new_page(width=A4_W, height=A4_H)
        draw_cpcc_header(p, page_num, "msyh", font_reg)
        return p, content_top

    page, y = new_manual_page()

    # Document banner block at top of page 1 (no separate empty cover page!)
    title_str = f"《{SOFTWARE_NAME}》用户操作说明书"
    sub_str = f"软件名称：{SOFTWARE_NAME}    版本号：{SOFTWARE_VERSION}    文档类型：用户操作手册"
    page.insert_text(fitz.Point(margin_x, y + 8), title_str, fontname="msyhbd", fontfile=font_bold, fontsize=16.5, color=(0.06, 0.14, 0.22))
    y += 28
    page.insert_text(fitz.Point(margin_x, y), sub_str, fontname="msyh", fontfile=font_reg, fontsize=9.8, color=(0.30, 0.35, 0.40))
    y += 14
    page.draw_line(fitz.Point(margin_x, y), fitz.Point(A4_W - margin_x, y), color=(0.20, 0.42, 0.55), width=1.1)
    y += 20

    for chap_title, blocks in sections:
        if y + 48 > content_bottom:
            page, y = new_manual_page()
        page.insert_text(fitz.Point(margin_x, y), chap_title, fontname="msyhbd", fontfile=font_bold, fontsize=13.0, color=(0.08, 0.22, 0.34))
        y += 22

        for kind, content in blocks:
            if kind == "h2":
                if y + 36 > content_bottom:
                    page, y = new_manual_page()
                y += 4
                page.insert_text(fitz.Point(margin_x, y), content, fontname="msyhbd", fontfile=font_bold, fontsize=11.0, color=(0.12, 0.28, 0.42))
                y += 19
            elif kind == "p":
                wrapped = wrap_prose("　　" + content, max_cols=76)
                for line in wrapped:
                    if y + 18 > content_bottom:
                        page, y = new_manual_page()
                    page.insert_text(fitz.Point(margin_x, y), line, fontname="msyh", fontfile=font_reg, fontsize=10.0, color=(0.10, 0.10, 0.10))
                    y += 17.5
                y += 4
            elif kind == "img":
                img_key, caption = content.split("|", 1)
                img_bytes = build_showcase_plate_bytes(img_key)
                if img_bytes:
                    box_w = A4_W - margin_x * 2
                    im_probe = Image.open(io.BytesIO(img_bytes))
                    box_h = min(215.0, box_w * (im_probe.height / max(1, im_probe.width)))
                    if y + box_h + 38 > content_bottom:
                        page, y = new_manual_page()
                    rect = fitz.Rect(margin_x, y, margin_x + box_w, y + box_h)
                    page.insert_image(rect, stream=img_bytes)
                    page.draw_rect(rect, color=(0.55, 0.62, 0.68), width=0.6)
                    y += box_h + 15
                    page.insert_text(fitz.Point(margin_x, y), caption, fontname="msyh", fontfile=font_reg, fontsize=9.0, color=(0.30, 0.35, 0.40))
                    y += 28

    doc.save(out_path, deflate=True, garbage=3)
    doc.close()
    return page_num


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for fp in (FONT_SIMSUN, FONT_MSYH, FONT_MSYH_BOLD):
        if not fp.exists():
            print(f"ERROR: Missing required Windows CJK font: {fp}", file=sys.stderr)
            sys.exit(1)

    ts_count, non_empty_loc, exec_loc = count_project_loc()
    src_pdf = OUT_DIR / f"01_{SOFTWARE_NAME}_{SOFTWARE_VERSION}_源程序鉴别材料_60页.pdf"
    manual_pdf = OUT_DIR / f"02_{SOFTWARE_NAME}_{SOFTWARE_VERSION}_用户操作说明书.pdf"
    summary_txt = OUT_DIR / "copyright_meta_summary.txt"

    src_pages, src_lines, first_line, last_line = generate_source_code_pdf(src_pdf)
    manual_pages = generate_user_manual_pdf(manual_pdf, exec_loc)

    # Self-verify generated PDFs using PyMuPDF
    d1 = fitz.open(src_pdf)
    assert len(d1) == 60, f"Expected 60 pages in source PDF, got {len(d1)}"
    p1_lines = [l for l in d1[0].get_text("text").splitlines() if l.strip()]
    p60_lines = [l for l in d1[59].get_text("text").splitlines() if l.strip()]
    d1.close()

    d2 = fitz.open(manual_pdf)
    assert len(d2) == manual_pages and manual_pages >= 6
    d2.close()

    summary = (
        f"软件全称: {SOFTWARE_NAME}\n"
        f"软件简称: 万法归宗\n"
        f"版本号: {SOFTWARE_VERSION}\n"
        f"TypeScript 源码文件数: {ts_count}\n"
        f"项目非空代码总行数: {non_empty_loc}\n"
        f"项目纯可执行业务代码行数(建议填报「源程序量」): {exec_loc}\n"
        f"源程序鉴别材料: {src_pdf.name} ({src_pages} 页 / 严格 {src_lines} 行 / 每页 50 行)\n"
        f"  - 第 1 页首行: {first_line}\n"
        f"  - 第 60 页末行: {last_line}\n"
        f"  - 第 1 页提取非空行数(含页眉页码): {len(p1_lines)}\n"
        f"  - 第 60 页提取非空行数(含页眉页码): {len(p60_lines)}\n"
        f"用户操作说明书: {manual_pdf.name} ({manual_pages} 页)\n"
    )
    summary_txt.write_text(summary, encoding="utf-8")
    print(summary)


if __name__ == "__main__":
    main()
