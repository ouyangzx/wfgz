---
id: kb-07-enemies-towers-and-stages
title: 07 · 敌怪生态、五行 Boss、阵法灵塔与秘境波次模块
module: enemies-towers-stages
sources:
  - src/xianxia/content/enemies.ts
  - src/xianxia/content/encounters.ts
  - src/xianxia/content/towers.ts
  - docs/06_STAGE_ADDICTION_EXPLORATION_TELEMETRY.md
version: 0.12.5
tags: [enemies, bosses, stages, terrain-hazards, encounters, stage-forks, waves, towers, tower-array]
---

# 07 · 敌怪生态、五行 Boss、阵法灵塔与秘境波次模块

> 返回总索引：[[README]] · 关联模块：[[01_architecture_core]] · [[03_causality_and_elements]]

---

## 一、 4 类小怪原型（`content/enemies.ts`, 272 L）

| Archetype ID | 名称 | 基础 HP | 移速 | 体型 | 撞门伤 | 元素 | 权重（总 100） |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| `crimson_imp` | 赤血小妖 | 26 | 3.1 | 0.62 | 3 | `fire` | 50 |
| `shadow_runner` | 幽影疾妖 | 19 | 4.3 | 0.54 | 2 | `void` | 28 |
| `venom_crawler` | 毒林精怪 | 34 | 2.7 | 0.66 | 3 | `wood` | 14 |
| `crimson_brute` | 血甲妖卒 | 78 | 2.2 | 0.96 | 6 | `fire` | 8 |

- 渲染采用 2×2 `minions_atlas.png` 精灵公告板单 DrawCall 合批（`MAX_MINIONS = 600`）。

---

## 二、 5 大五行 Boss 轮换序列（`BOSS_CATALOG` & `BOSS_SEQUENCE`）

所有 Boss 均带护盾条、二阶段狂暴（50% HP）、红圈预警技能，以及**决定克制配装的专属战术特性**：

| Boss ID | 名称 | 元素 | 弱点元素 | 基础 HP / 护盾 | 移速 | 战术特性 (`trait`) | 破局提示 |
| :--- | :--- | :-: | :-: | :-: | :-: | :--- | :--- |
| `flame_lord` | 焚天炎魔 | `fire` | `water` | 5,800 / 2,200 | 1.05 | `flame_aura` | 冰龙破盾 ×300% |
| `ancient_treant` | 幽冥古树王 | `wood` | `metal` | 7,600 / 2,400 | 0.88 | `regen_roots` | 疯狂回血，🔥灼烧可禁疗 + 金系破甲 |
| `iron_golem` | 玄铁石傀 | `earth` | `wood` | 9,900 / 3,300 | 0.82 | `iron_armor` | 重甲减伤，木毒无视护甲 / 雷火超载破霸体 |
| `abyss_dragon` | 沧溟蛟龙 | `water` | `thunder` | 13,000 / 4,050 | 1.15 | `frost_surge` | 寒雾护体，⚡雷链水面导电双倍破盾 |
| `sword_fiend` | 剑冢魔君 | `metal` | `fire` | 16,800 / 5,000 | 1.20 | `blade_reflect` | 剑甲偏折，🔥烈焰熔金破甲 |

### 五大妖隐藏破局彩蛋（`encounters.ts` `BOSS_SECRET_COUNTERS`，Round 12 已实装）

每条首次触发额外奖励 **`+15 灵石`**（收录至图鉴「✨ 奇遇彩蛋」）并立即造成高额机制破盾与真伤：

| Secret ID | 对应大妖 | 称号 | 触发条件 | 额外破盾 | 额外真伤 |
| :--- | :--- | :--- | :--- | :-: | :-: |
| `flame_lord_ice_thunder` | 焚天炎魔 | ❄️⚡ 冰雷镇炎魔 | 二阶段触发水火蒸发或极寒超导破盾 | `35%` | `12%` |
| `ancient_treant_fire_bloom` | 幽冥古树王 | 🔥🌿 薪火焚古树 | 灼烧禁疗状态下触发业火反应或烈绽放 | `30%` | `14%` |
| `iron_golem_overload_shatter` | 玄铁石傀 | ⚡🌋 天雷碎玄铁 | 雷火超载或岩火地裂震撼石傀护盾 | `40%` | `12%` |
| `abyss_dragon_superconduct_surge` | 沧溟蛟龙 | 🐉⚡ 九霄伏沧蛟 | 连续引动极寒超导导电贯体 | `38%` | `13%` |
| `sword_fiend_double_perfect_dash` | 剑冢魔君 | ⚔️💨 以剑破剑 | 交锋期间累计 2 次极限闪避反斩 | `55%` | `15%` |

---

## 三、 6 重秘境双刃地形机关、8 种动态奇遇与战中分岔口（Round 12 已实装）

### 3.1 六重秘境剧本与地形因果机关（`enemies.ts`, 385 L）
支持 `stage_1..6` 兼容别名（`resolveCanonicalStageId`）与 `getNextStageTeaser` 下一重秘境预告卡；遵循 `DOC-06` **4 分钟峰终心流波形**（W1 破封 → W2 化学初尝 + 战中分岔口 → W3 Lv.3 分道即拿中段大妖验货 → W4 无双泄洪 `peakKills3s ≥ 40` + 合道觉醒 → W5 终局破盾 + 下重预告）：

| # | Stage ID | 秘境名称 | HP / 移速 / 奖励倍率 | 首通 (灵石/图纸) | 中段 / 关底大妖 | 双刃剑地形因果机关（`TERRAIN_MECHANIC_SPECS`） |
| :-: | :--- | :--- | :-: | :-: | :--- | :--- |
| 0 | `stage_qingyun` | 第一重 · 青云山门 | `1.00 / 1.00 / 1.00` | `80 / 2` | `flame_lord` / `ancient_treant` | `none`（护山灵泉安全建基线） |
| 1 | `stage_magma` | 第二重 · 赤焰熔谷 | `1.32 / 1.08 / 1.35` | `140 / 3` | `flame_lord` / `iron_golem` | `lava_fissures`：每 `9.5s` 喷火域（`r=4.4`），小怪加速但我方可白嫖剑过火海/黑洞吞火 |
| 2 | `stage_glacier` | 第三重 · 沧溟寒渊 | `1.62 / 1.14 / 1.65` | `180 / 4` | `iron_golem` / `abyss_dragon` | `glacier_surge`：每 `10.5s` 极寒冰潮（`r=4.8`），免费铺全图导电冰面 |
| 3 | `stage_venom` | 第四重 · 万毒灵森 | `2.15 / 1.22 / 2.15` | `220 / 5` | `ancient_treant` / `abyss_dragon` | `venom_mist`：每 `10.0s` 毒瘴（`r=4.6`）+ 小怪亡语涂木（`r=2.2`），天然水生木/木生火核爆场 |
| 4 | `stage_swordtomb` | 第五重 · 九幽剑冢 | `2.55 / 1.28 / 2.60` | `280 / 6` | `abyss_dragon` / `sword_fiend` | `ancient_swords`：每 `12.0s` 古剑共鸣（`r=4.2`），联动灵塔与万剑流 |
| 5 | `stage_chaos` | 第六重 · 混沌归墟 | `3.15 / 1.34 / 3.20` | `380 / 8` | `flame_lord` / `sword_fiend` | `tribulation_bolts`：每 `8.5s` 天劫落雷（`r=4.5`），高压高频超导/超载场 |

### 3.2 八种动态战场奇遇与 Wave 2→3 秘境分岔口（`content/encounters.ts`, 464 L）
- **8 种零新增 DC 动态奇遇（`DYNAMIC_ENCOUNTERS`，单局按权去重抽取）**：`qi_node`（聚灵阵眼，+45% 剑心/回血）、`elite_chest`（仙宝灵匣，八卦天胡转盘）、`ancient_sword_stele`（上古剑碑，免费剑碑+全屏剑雨）、`demon_altar`（封印魔碑，古妖将双倍灵石+灵匣）、`spirit_spring`（护山灵泉，双回 25% 血+铺水脉）、`thunder_pylon`（九霄雷桩，6 道神雷+12s 急速）、`golden_bounty_imp`（金光运宝妖，截杀立爆 +35 灵石）、`realm_rift`（黄金财宝裂隙，全屏经验喷泉+法宝图纸×1+满剑心）。
- **Wave 2→3 战中分岔口（`STAGE_FORK_CATALOG`）**：3 组固定二选一（`blood_canyon` 血妖峡 / `flame_nest` 赤焰妖巢 / `treasure_abyss` 聚宝渊 vs `dao_spring` 悟道泉 / `ancient_array` 上古残阵）+ `18% + min(10%, stageIdx*2%)` 概率出现神秘第三岔路 **`void_mist`（归墟迷雾：`fusionWeight ×1.8` + 必刷 `realm_rift`）**；Round 13 已打通分岔口 `fusionWeightMult` 直入 `rollUpgrades`。

### 3.3 5 波标准节奏（约 4 分 25 秒）与无尽渡劫
- **W1（35s）**：22 怪热身 → 快速升 2–3 级破封核心技能；
- **W2（45s）**：75 怪 + 动态奇遇 + 波末触发 Wave 2→3 秘境分岔口；
- **W3（55s）**：125 怪 + Lv.3 分道验货 + 中段大妖战；
- **W4（60s）**：235 怪无双泄洪高潮 + 合道觉醒；
- **W5（70s）**：190 怪 + 关底大妖（击杀通关可转无尽渡劫 Wave 6+，每波 52s，按 `BOSS_SEQUENCE` 轮换）；
- `XP_TABLE = [18, 32, 52, 78, 112, 155, 208, 272, 350, 440]`；`WAVE_TARGET_LEVELS = [3, 5, 6, 8, 10]`。

---

## 四、 3 类可部署 3D 阵法灵塔（`content/towers.ts`, 46 L）

| TowerKind | 名称 | 元素 | 存续 | 攻击间隔 | 射程 | 基伤 | 核心联动 |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| `thunder_pagoda` | ⛩️ 八卦引雷塔 | `thunder` | 24s | 1.45s | 13.5 | 44 | 10 目标紫雷链，触发冰面导电/雷火超载 |
| `frost_altar` | ❄️ 寒冰聚灵坛 | `water` | 24s | 1.80s | 10.5 | 32 | 周期极寒冲击波冻结大群并铺 288 格冰域 |
| `sword_monolith` | 🗡️ 剑冢残碑 | `metal` | 26s | 0.78s | 24.0 | 36 | 高速穿透飞剑群收割漏怪，适配穿火/穿冰 |

- **阵法几何联动（`engine.ts`）**：场上上限 `MAX_ACTIVE_TOWERS = 5`；任意两塔间距 `≤ 19.5` 自动拉出 **3D 激光光栅**（割伤并挂 `conductive` 触发「阵塔协击」）；≥3 座互相连通形成最多 2 个 **「三塔诛仙大阵」**紫金三角阵面；若已解锁「万碑御剑天罗」合道，主角每次剑诀驱动全塔齐射镜像剑气。
