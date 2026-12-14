---
id: kb-02-skills-and-evolution
title: 02 · 技能体系、载体注册表与四层晋升模块
module: skills-evolution
sources:
  - src/xianxia/content/spells.ts
  - src/xianxia/content/swordArchetype.ts
  - src/xianxia/content/fusions.ts
  - src/xianxia/content/upgrades.ts
  - src/xianxia/core/spellRegistry.ts
  - docs/04_SKILL_EVOLUTION_AND_CAUSALITY.md
  - docs/05_VFX_PERF_CAUSALITY_AND_MYRIAD_SWORD.md
version: 0.12.5
tags: [spells, carriers, branches, sword-myriad, fusions, upgrades, oaths, progression, creative-roadmap]
---

# 02 · 技能体系、载体注册表与四层晋升模块

> 返回总索引：[[README]] · 关联模块：[[03_causality_and_elements]] · [[05_skill_vfx_and_combo_design]] · [[06_ai_forge_and_ugc]]

---

## 一、 技能数据三段模型与 10 大法术载体

所有内置技能与 AI 自创神通统一使用 `SpellSpec`（`core/types.ts`）三段结构：
1. **Stage 1（施法形态）**：`carrier`（10 种载体）+ `primary / secondary`（7 大元素）；
2. **Stage 2（弹道与修饰）**：`trajectory`（**5 种**：`straight | homing | boomerang | slither | seek_chain`）+ `modifiers`（`pierce | split | vortex | shatter | giant | rapid`）+ **定位/附着标签**（`roleTag` / `icdGroup` / `gaugeUnits`）；
3. **Stage 3（因果触发器）**：`triggers`（`on_hit_split | on_kill_explode | on_crit_lightning | on_expire_nova | on_dash_cast`）。

### 10 大已注册载体（`core/spellRegistry.ts`, 704 L）

| Carrier ID | 对应默认技能 / 场景 | 核心底层调用 | 特殊进化/合道挂钩 |
| :--- | :--- | :--- | :--- |
| `sword_fan` | **青云剑诀**（初始解封） | `spawnProjectile`（V 字雁行阵）+ `spawnCastSlash` | Lv.2 转追踪；`sword_giant` 斩破空巨剑（Lv.5+天剑雨）；`sword_tempest` 回旋剑轮（Lv.5+360°剑幕）；合道 `sword_fire`/`sword_ice`/`tower_sword` |
| `ice_dragon` | **沧溟冰龙**（局内解封） | `spawnIceDragon` + `spawnShockwave` | `ice_twin` 反相位双龙长河；`ice_meteor` 极速穿刺 + 沿途冰笋 + Lv.5 绝对零度；合道 `ice_thunder` |
| `chain_nova` | **九霄雷链**（局内解封） | `castLightningChain` | `thunder_pillar` 锁 Boss/精英 3–4 道天雷柱；`thunder_grid` 跳跃/分叉翻倍 + 8.8m 冰面超导 |
| `flame_vortex` | **八卦火域**（局内解封） | `spawnVortex('vortex')` | `vortex_furnace` 定点大半径 + 消散 3–5 陨火 + Lv.5 280% 灼烧坍缩；`vortex_twin` 双旋自带尸爆；合道 `sword_fire` 喷 6 炎剑 |
| `sword_rain` | AI 创法 / Q 大招 | `spawnSkySwordRain`（12–20 剑插地共振齐爆） | Lv.3 追加破空巨剑 |
| `sword_domain` | AI 创法 | `spawnSwordDomain`（站阵内冷却 ×0.68 / 伤害 ×1.3） | 场上最多 1 个，触发「剑域回响」 |
| `black_hole` | AI 创法 | `spawnVortex('black_hole')` | 靠近火域触发「黑洞吞火 · 星炎超新星」（半径 ×1.45、伤害 ×1.8） |
| `meteor_slam` | AI 创法 / 炎炉消散 | `spawnMeteorDrop`（3+ 陨石） | 对冻结目标触发直接处决秒杀 |
| `frost_wave` | AI 创法 | `spawnFrostWave`（3D 卷曲海啸墙） | Lv.3 或 `split` 施放 2 浪 |
| `deploy_turret` | AI 创法 | `deployTower` | Lv.3 一次部署 2 座灵塔 |

### 冷却与伤害缩放公式（`spellRegistry.ts`）
- **冷却**：`max(0.22, baseCD * 0.93^(min(5, lv)-1) * rapid(0.82) * domain(0.68) * realmCdMult * branchCdMult * transcendCdMult)`
  - 分支冷却代价：`sword_giant` ×1.18、`ice_twin` ×1.15、`vortex_furnace` ×1.22。
- **伤害**：`(baseDmg + (min(5, lv)-1)*0.34*baseDmg + heroLv*3.5) * globalDmgMult * giant(1.18) * domain(1.30) * lv5(1.24) * transcendDmgMult * (1 + soulCorePct)`。

---

## 二、 四层纵深晋升矩阵与 9 大分支（`content/spells.ts`, 451 L + `swordArchetype.ts`, 224 L）

从凡人开局（仅解锁 2 剑直线 `sword`，其余 3 槽封印）到化境无极的完整路径；Round 11 新增 **4 大定位标签、两档 ICD/元素量** 以及剑系 **三向分道 C 路「万剑归宗」**：

| 槽位（定位 · ICD · 元素量） | Lv.2 质变 | Lv.3 互斥分道（共 9 分支） | Lv.4 因果铸印 | Lv.5 分支圆满法相 |
| :--- | :--- | :--- | :--- | :--- |
| **`sword` 青云剑诀**<br>`⚔️驻场主C · 3hit · 0.35U` | 御剑追踪（+2 剑、自动追踪） | **A · `sword_giant` 破空巨剑**：6m 巨剑贯场破盾（剑数 -2、CD +18%）<br>**B · `sword_tempest` 旋风剑轮**：回旋 + 分裂 3 子刃（单剑伤 -18%）<br>**C · `sword_myriad` 万剑归宗 *(Round 11 已实装)***：背后 160° 悬剑光环波浪齐发 → `seek_chain` 强追踪（`11.5 rad/s`）穿敌折返连追（击退 -40%） | **`sword_cd_refund` 剑意回流**：命中带状态怪全队返还 0.06s CD + 穿透 +1（`seek_chain` 每次折返额外 +12% 伤，上限 3 层 +36%） | A：**天剑斩仙**（巨剑+6 剑天剑雨）<br>B：**天罗剑狱**（360° 12 剑幕）<br>C：**万剑归宗 · 诛仙剑海**（每 3 轮 18 柄双环青金剑雨 + 穿火/冰分影） |
| **`ice` 沧溟冰龙**<br>`❄️先手挂元素 · 0-ICD · 1.0U` | 极寒长河（冰道更宽持久） | **A · `ice_twin` 双龙冰原**：反相位双龙铺全图冻土（单伤 -22%、CD +15%）<br>**B · `ice_meteor` 玄冰陨笋**：疾驰爆发冰笋、对冻结 2.2× 处决（铺冰减半） | **`ice_tower_haste` 寒脉聚塔**：冰域内灵塔攻速 +30%，穿冰飞剑额外 +20% 伤 | A：**沧溟冰海**（扩容 + 终结 12 冰棱）<br>B：**绝对零度**（<18% 血小妖即死） |
| **`lightning` 九霄雷链**<br>`⚡高频引爆 · 0-ICD · 1.0U` | 裂空分叉（跳数/支弧翻倍） | **A · `thunder_pillar` 九霄天雷柱**：锁大妖/精英连降 3 天雷柱（常规跳数 -40%）<br>**B · `thunder_grid` 全图超导电**：跳数/分叉翻倍、冰面 8.8m 超导（单伤 -20%） | **`lightning_tower_volley` 引雷共鸣**：触发反应驱动最近灵塔立刻齐射（0.8s ICD） | A：**太虚紫霄劫**（4 柱 + 无视 50% 大妖盾减伤）<br>B：**雷域永动**（高压电网跃迁） |
| **`vortex` 八卦火域**<br>`🔥脱手后台 · 3hit · 1.0U` | 烈焰牵引（吸聚半径扩大） | **A · `vortex_furnace` 太古炎炉**：超大定点聚怪 + 消散 3 陨火（定点、CD +22%）<br>**B · `vortex_twin` 双旋尸爆**：2 道疾行火龙卷自带尸爆（半径 -25%） | **`vortex_fire_pill` 真火炼丹**：每灼烧 5 怪回 3% 护山阵血 + 点亮 6s 护体炎剑 | A：**红莲业火阵**（5 陨火 + 280% 灼烧折算真伤）<br>B：**焚天火海**（双旋陨火 + 6s 火海） |
| **`custom` 自创神通** | 神通初成 | — | **`custom_field_paint` 双脉同涂**：副元素同步涂抹 288 格灵脉场 | **鸿蒙极境**（全域多体暴走） |

### 「万剑归宗 (`swordArchetype.ts`, 224 L)」实机运动学参数
- **悬剑阵**：`160°` 莲弧、内外环半径 `2.35 / 3.15`、错峰离阵 `0.10 + i*0.022s`、背后竖立 `4.8m`（大爆发 `5.8m`）八卦光环（零新增 DC 复用 `InstancedCastSealPool`）；
- **发数**：Lv3 `7` 柄 / Lv4 `9` 柄 / Lv5 `12` 柄（含加量上限 `18`）；Lv5 每第 `3` 轮 `18` 柄双环（上限 `24`）；
- **智能索敌与绕斩**：初扫 `32m`、重锁 `14m`、反过杀上限（大妖 `4` / 精英 `3` / 小怪 `2`）、速 `31.5 → 42.0`、转向 `11.5 rad/s`；单大妖触发 `3.2m` 切线外掠 + 至多 3 圈**「游剑绕斩」**（Round 13 增加边墙内偏防贴墙）。

### Lv.6+ 化境无极缩放（`computeTranscensionStats`）
- `extraLevels = max(0, level - 5) + max(0, ascendStacks)`
- 每层：`damageMult = 1 + 0.14 * extra`、`cooldownMult = max(0.62, 0.94^extra)`、`extraCount = min(6, floor((extra+1)/2))`、`shieldBreakMult = 1 + 0.25 * extra`。

---

## 三、 五大已实装双法合体超武（`content/fusions.ts`, 276 L）

采用 **「法相共鸣叠加态」**（不吞槽位，满足双槽 Lv.3 + 实战因果 5 次即以置顶神话金卡进入升级池）：

| Fusion ID | 名称 | 解锁配方 | 实机质变机制 |
| :--- | :--- | :--- | :--- |
| `fusion_sword_fire` | **🔥⚔️ 焚天诛仙剑阵** | 剑 Lv.3 + 火 Lv.3 + 5 次 `sword_fire` | 火龙卷施放与每 0.6s 喷射 6 道追踪炎剑；青云剑诀前方自动铺火尾流 |
| `fusion_ice_thunder` | **❄️⚡ 九霄极导天狱** | 冰 Lv.3 + 雷 Lv.3 + 5 次 `frost_conduct` | 冰道升级为雷冰超导带（持续感电、脆弱易伤从 +35% 升至 **+70%**），雷链射程 +5、分叉 +3 |
| `fusion_sword_ice` | **❄️⚔️ 太阴碎星剑河** | 剑 Lv.3 + 冰 Lv.3 + 5 次 `sword_frost` *(玄冰剑心降至 2 次)* | 飞剑碎冰保留 1.45s 冻结态，每次碎冰斩迸射 3 根追踪冰枪穿透后排 |
| `fusion_tower_sword` | **⛩️⚔️ 万碑御剑天罗** | 剑 Lv.3 + 曾激活三塔诛仙大阵 | 每次施放青云剑诀，全场所有灵塔同步向妖群齐射 1 轮破甲剑气镜像（继承 `seek_chain`） |
| `fusion_myriad_thunder` | **⚡⚔️ 九霄御剑天雷阵** *(Round 11 新增)* | 剑 Lv.3（选 `sword_myriad`）+ 雷 Lv.3 + 5 次因果 | 追踪飞剑每次穿敌折返索敌时，在旧新目标间拉出高压导电紫霄雷弧织成 3D 剑雷天网 |

- *`DOC-04` 后续规划待补 2 套合道*：**💥⚡ 劫火天雷大阵**（雷火超载改向心内爆 + 双天雷连劈）、**☯️✨ 鸿蒙合道仙法**（自创 Lv.3 + 基础 Lv.5 双向继承 Trigger 与场域涂抹）。

---

## 四、 38 张肉鸽升级池、禁忌誓约与天胡暴击（`content/upgrades.ts`, 1,022 L）

`UPGRADE_POOL` 实际含 **38 张卡**（4 解封 + 4 禁忌誓约 + **5 合道超武金卡** + **21 流派核心卡**（含 Round 11 新增神话卡 `sword_myriad_echo` 万剑归心·折返增殖）+ 4 化境无极卡）：
- **4 张禁忌誓约（`CURSED_OATH_CODEX`，Lv.3+）**：`oath_blood_sword`（嗜血剑契）、`oath_lone_blade`（孤剑绝阵）、`oath_heavy_cast`（重法慢吟）、`oath_last_stand`（破釜沉舟）。
- **Round 13 `RollUpgradesOptions` 联调**：新增 `{ forceHighRarity, fusionWeightMult }`，全面打通灵匣/升级天胡暴击（`rarity_up` 屏蔽低阶卡并赋予神话 `1.65×` 权重；`三花聚顶`/`五气朝元` 触发额外自动扫牌且严格排除禁忌誓约）及 Wave 2→3 战中分岔口合道加权。
- **抽卡护栏**：锁定槽位与被封印的 `tower_array` 永不污染卡池；含禁忌誓约弹窗禁用「我全都要」激励广告。

---

## 五、 隔壁规划融合：`DOC-04` 前瞻创意机制与丹田周天路线（v1.2–v2.0）

为避免跨会话重复造轮子，以下 `docs/04` 规划的高差异化创意机制已与 [[09_xianxia_culture_and_skill_vfx_codex]] 文化特效蓝图完成去重对齐：
- **空间拓扑（v1.2）**：乾坤折跃门（双门弹珠×2）、**太极八卦分光镜**（已与 `09 #20` 合并为第 4 类折射灵塔）、画地为牢（走位闭合圈吸收 288 格引爆）、三塔一线超级轨道炮；
- **时间与因果逆转（v1.3）**：光阴残影（3s 过去身回放）、因果赊账（先果后因 + 极限闪避反斩自伤天雷）、**青铜日晷 · 岁月枯荣阵**（已与 `09 #21` 合并：零 Pass 雕像定身 + DoT ×5 结算）；
- **活体器灵与生态转化（v1.3）**：本命剑胎（喂招成长器灵）、**大司命招魂万魂幡**（已与 `09 #3` 合并：0 DC 敌怪转化金光傀儡）、**青帝建木灵种**（已与 `09 #4` 合并：遇水/火三连变生态树）；
- **玩家轻量因果编排（v1.2）**：「丹田周天」2 条可见可点「因➔果」连线槽（暴击引动 / 身法借法 / 破盾追击 / 阵塔同频 / 残血绝杀 / 终结接力）。
