---
id: kb-08-meta-commercial-ui-platform
title: 08 · 局外养成、商业化配置、UI、音效与小游戏平台模块
module: meta-commercial-platform
sources:
  - src/main-minigame.ts
  - src/xianxia/meta/runes.ts
  - src/xianxia/meta/artifacts.ts
  - src/xianxia/meta/beasts.ts
  - src/xianxia/meta/cultivationRealm.ts
  - src/xianxia/meta/dungeons.ts
  - src/xianxia/meta/retentionHooks.ts
  - src/xianxia/meta/staminaPatrol.ts
  - src/xianxia/meta/progression.ts
  - src/xianxia/core/sectMeta.ts
  - src/xianxia/core/compendium.ts
  - src/xianxia/core/feelTelemetry.ts
  - src/platform/monetizationConfig.ts
  - src/platform/analytics.ts
  - src/platform/minigame.ts
  - src/platform/wxAdapter.ts
  - src/xianxia/ui.ts
  - src/xianxia/uiCommercial.ts
  - src/xianxia/ui/uiAtlasManifest.ts
  - src/xianxia/ui/uiAtlasLoader.ts
  - src/xianxia/uiCanvas/CanvasUiManager.ts
  - src/xianxia/uiCanvas/modals.ts
  - src/xianxia/uiCanvas/primitives.ts
  - src/xianxia/uiCanvas/layout.ts
  - src/xianxia/audio.ts
  - scripts/build-minigame.mjs
  - scripts/pack-ui-atlas.py
version: 0.19.0
updated: 2026-12-15
tags: [meta, runes, artifacts, beasts, dungeons, retention-hooks, feel-telemetry, patrol, monetization, iaa, bi-analytics, minigame, native-zero-dom, ui-atlas, audio]
---

# 08 · 局外养成、商业化配置、UI、音效与小游戏平台模块

> 返回总索引：[[README]] · 关联模块：[[01_architecture_core]] · [[06_ai_forge_and_ugc]]

---

## 一、 局外养成七柱、日常试炼与心理留存钩子（Round 12–13 已实装）

### 1. 宗门道场天赋（`core/sectMeta.ts`, 432 L，存储 `wanfa_sect_meta_v1`）
- 初始赠送 60 灵石；6 项永久天赋（Lv0–5，消耗 `[30, 65, 110, 175, 260]`）：`sword_body`、`gate_ward`、`qi_flow`、`element_mastery`、`tower_craft`、`dao_insight`。

### 2. 本命法宝六槽无损强化（`meta/artifacts.ts`, 706 L · Round 12 新增，存储 `wanfa_artifacts_v1`）
- 初始赠 12 张图纸；槽位级无损继承，上限 `ARTIFACT_MAX_LEVEL = 30`，**7 阶品质倍率**（凡品 `1.0×` → 灵品 `1.2×` Lv5 → 玄品 `1.44×` Lv10 → 地品 `1.72×` Lv15 → 天品 `2.08×` Lv20 → 鸿蒙 `2.5×` Lv25 → 混沌至宝 `3.0×` Lv30）：
  - `sword`（本命飞剑，伤害倍率）、`robe`（九霄道袍，气血上限）、`jade`（太极玉佩，暴击率上限 `+32%` / 暴伤上限 `+115%`，Round 13 已接通大妖 `damageBoss`）、`array`（八卦阵盘，灵塔增伤）、`boots`（御风灵履，移速上限 `+36%`）、`crown`（紫府道冠，反应增伤）。

### 3. 灵脉道纹系统（`meta/runes.ts`, 955 L，存储 `wanfa_runes_v1`）
- **6 槽 × 5 孔 = 30 镶嵌位**，5 品质（蓝 62% / 紫 28% / 橙 8% / 红 1.8% / 至尊 0.2%，合规公示）；10 抽保紫、30 抽保橙；7 条实装质变词条（`gate_shield_blocks ≤15`、`causal_instakill_chance ≤15%`、`cooldown_reduction ≤35%`、`starting_ult_charge ≤100%`、`xp_pickup_bonus ≤250%`、`start_with_lightning`、`stone_gain_bonus ≤100%`）；5 合 1 仅消耗未镶嵌道纹。

### 4. 秘境日常试炼：灵脉矿洞 + 50 层通天剑塔（`meta/dungeons.ts`, 426 L · Round 12 新增，存储 `wanfa_daily_dungeons_v1`）
- **⛏️ 灵脉矿洞**：90s 护山免伤刷怪狂掘，每日 `2` 免费 + `1` 广告；按击杀数与通关重数结算灵石、法宝图纸与道纹碎片。
- **🗼 通天剑塔**：`50` 层（每层 `60s`），逢 `5` 层轮换大妖里程碑（首通必掉紫/橙道纹 + 12 碎片 + 2 洗炼露）；每日 `1` 免费 + `1` 广告按最高层一键扫荡；Round 13 修复剑塔精英撞门回弹防软锁与失败不刷主线安慰灵石。

### 5. 体力与 12 小时洞府闭关挂机（`meta/staminaPatrol.ts`, 513 L，存储 `wanfa_stamina_patrol_v1`）
- 体力上限 `30`，每 `6` 分钟回 1 点，单局耗 `5` 点，首章首战免体力；闭关上限 `12h`（`18 + 6C + 0.35C²`/h）；**Round 13 新增防调表回拨守卫**（`patrolStartAt > nowMs` 直接钳位 `nowMs` 杜绝白嫖）。

### 6. 统一聚合器、7 日签到与心理留存钩子（`progression.ts`, 679 L + `retentionHooks.ts`, 433 L）
- `computeAllMetaBonuses(out?)` 聚合 `sectMeta + artifactStore + runeStore + spellCodex`（冷却下限 `0.55`，复用 scratch 对象需浅拷贝）；Round 13 统一由 `platform.getTotalDailyAds()` 权威计数防每日观礼偏差。
- **`retentionHooks.ts` 三大心理引擎（Round 12–13）**：
  1. **蔡加尼克「只差一步」牵引横幅（`computeZeigarnikGoals`）**：从 7 条未完成目标（大妖残血 ≤25% / 合道临门 / 道纹可 5 合 1 / 悟道保底临门 / 图鉴可领精确灵石 / 闭关可收 / 新秘境待启）排优取前 2 一键直达；
  2. **升级与灵匣天胡暴击（`rollUpgradeJackpot`）**：普通升级 `12%–18%` 触发全金/双升/满剑心；灵匣八卦转盘 **`22% 三花聚顶（3 连收）` / `6% 五气朝元（5 连天胡）`**（Round 13 全量接通 `engine.ts` 且排除禁忌誓约）；
  3. **10 秒即刻复仇诊断卡（`computeDefeatDiagnosis`）**：标记大妖近失（`≤22%` 血）、给出元素克制提示并精确校验真实可强化/升品资源一键路由复仇。

### 7. 迷雾万法图鉴 6 标签（`core/compendium.ts`, 449 L）
- 升级为 **6 页签**（`仙法演化 / 山海妖录 / 灵脉因果 / 灵塔誓约 / ✨ 奇遇彩蛋 / 藏经阁`），全量替换空白 `???` 为 **69 条诗意半线索**（39 条 `MISTY_CLUES` + 30 条隐世真言线索，Round 13 修复 3 处分支键名）；常规词条 `+10 灵石`，大妖隐藏破局与隐世真言 **`+15 灵石`**。

---

## 二、 商业化合规锁、BI/爽点双遥测与小游戏构建（`src/platform/*` + `feelTelemetry.ts`）

| 文件 | 职责与核心配置（Round 12–13 最新） |
| :--- | :--- |
| `monetizationConfig.ts` (310 L) | 编译期锁定 `MONETIZATION_MODE = 'iaa_only'`（0 内购）；10 大激励点位日上限（Round 13 调优：`fast_patrol 2→3`、`free_rune_chest 4→5`）；默认 `assumedEcpmCny = 42` |
| `analytics.ts` (328 L) | **32 条标准漏斗 BI 事件**（`__XIANXIA_BI__`）；Round 13 为 `meta_upgrade.system` 补齐 `'artifact' | 'dungeon'` 精准归因 |
| `feelTelemetry.ts` (847 L) | **18 项爽点心流诊断 SDK**（`__XIANXIA_FEEL__`，4 组指标 + 综合评分 `甲上/甲等/乙等/待调`）+ 全项目唯一 `stage_end` 汇总发射器 |
| `minigame.ts` + `wxAdapter.ts` | 自动识别 `tt > wx > web`；支持 `loadSubpackage('vfx_pbr' | 'meta_art')`、`resolveVfxAssetUrl`、`resolveMetaArtAssetUrl`、`createOffscreenCanvas`、激励视频/震动/分享/低内存自动切 `eco`；*上线前仅需替换真实 `AD_UNIT_IDS`* |
| `scripts/build-minigame.mjs` | 输出零 DOM 原生 `dist-minigame/` 并执行 **12 规则 Pure-IAA 合规扫描** + 3 包自动拆分；**v0.19.0 实测主包 `1,990.94 KB (1.94 MB <= 2.00 MB 快开目标，占 4 MB 上限 48.61%)`**、`subpackages/vfx_pbr` **`1.68 MB`**、`subpackages/meta_art` **`0.39 MB`** |

---

## 三、 双端 UI 架构（Web DOM + 9:16 原生零 DOM Canvas UI）与品牌视觉资产

1. **9:16 原生零 DOM Canvas UI（已全量落地：`src/main-minigame.ts` + `src/xianxia/uiCanvas/`）**：
   - `CanvasUiManager.ts` / `modals.ts` / `primitives.ts` / `layout.ts` 完整实现微信/抖音 9:16 竖屏单手 UI：0 DOM 依赖，在离屏 2D 画布按脏标记重绘后 1-DC 正交叠加到 WebGL，严格避让右上角小游戏胶囊（`menuButtonRight`）与底部安全区；
   - **Wave 1 品牌与国潮 9-Slice UI 图集（`scripts/pack-ui-atlas.py`）**：
     - `public/assets/ui/ui_core_atlas.webp`（`66.8 KB`，1024×512）：含 `frame_jade_modal` / `frame_gold_card` / `btn_cinnabar_pill` / `ring_lotus_btn` 9-Slice 宫格面板与 8 枚无框核心图标（`icon_ad_seal` 替代 `📺`、`icon_spirit_stone` 等），由自动生成的 `uiAtlasManifest.ts` + `uiAtlasLoader.ts` 零配置渲染；
     - `public/assets/ui/title_logo_wanfa.webp`（`39.2 KB`）：Python + 系统楷体 `simkai.ttf` 精准合成金箔书法主标题 + 朱砂「仙」篆印（零 AI 错笔乱字）；
     - `public/assets/ui/splash_keyart_9x16.webp`（`32.2 KB`）：9:16 竖屏闪屏主视觉，退场即调用 `disposeSplashKeyartImage()` 立刻释放显存；
     - `public/assets/sprites/boss_warning_banner.webp`（`13.7 KB`）与 `hero_dharma_avatar.png`（`35.5 KB`）：自动拆入 `subpackages/meta_art/`；
   - **路线 A 战斗 HUD 对齐**：统一「⛩️ 护山气血」单血条、支持长按拖拽 3D 灵塔虚影落子、3 枚金色圆环操作区（破招 / 灵塔 / 剑心大招），移除摇杆与托管键；战斗与大厅顶底遮罩减薄至 `0.36/0.32` 保持 3D 战场清朗通透。
   - **本地竖屏调试入口**：`npm run dev` 访问 `http://localhost:5173/minigame-preview.html` 即可 1:1 实时联调零 DOM 小程序版。
2. **Web 完整版 DOM UI（`ui.ts` + `uiCommercial.ts` + `uiDaoPavilion.ts` + `style.css` + `styles/`）**：
   - 与原生版共享全部 Wave 1 书法 Logo、Boss 预警横幅、路线 A 单血条与拖拽放塔交互，同时提供 30 章秘境选关、万法参悟台（残卷寻道 BD）、6 标签迷雾图鉴与 18 项爽点遥测面板。
3. **`audio.ts`**：0 音频包体占用的纯 Web Audio API 五声音阶程序化合成器，内置 5 轨节流。
