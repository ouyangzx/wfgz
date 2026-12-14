---
id: kb-03-causality-and-elements
title: 03 · 五行灵脉场域与因果连锁引擎模块
module: causality-elements
sources:
  - src/xianxia/content/elements.ts
  - src/xianxia/content/reactions.ts
  - src/xianxia/core/elementalField.ts
  - src/xianxia/core/elementalGauge.ts
  - src/xianxia/core/causalScheduler.ts
  - src/xianxia/content/fusions.ts
version: 0.12.5
tags: [elements, elemental-field, elemental-gauge, causal-scheduler, reactions, resonances, causality, synergies]
---

# 03 · 五行灵脉场域与因果连锁引擎模块

> 返回总索引：[[README]] · 关联模块：[[02_skills_and_evolution]] · [[04_vfx_and_shaders]] · [[05_skill_vfx_and_combo_design]]

---

## 一、 七大元素与克制关系矩阵（`content/elements.ts`, 88 L）

| 元素 | 中文 | 色值 Hex | 克制目标 (`counters`) | 战局定位与基础状态 |
| :--- | :---: | :---: | :--- | :--- |
| `metal` | 金 ⚔️ | `0xffcf56` | `wood` | 破甲击退 · 高暴击 |
| `wood` | 木 🌿 | `0x4ade80` | `earth` | 寄生剧毒（`poisoned`）· 无视护甲 |
| `water` | 水 💧 | `0x38bdf8` | `fire` | 寒潮冻结（`frozen`）· 碎冰暴击 |
| `fire` | 火 🔥 | `0xff5a26` | `metal`, `wood` | 业火灼烧（`burning`）· 禁疗木 Boss |
| `earth` | 土 ⛰️ | `0xd99b43` | `water` | 重压压扁（`squash`）· 震飞眩晕 |
| `thunder` | 雷 ⚡ | `0xc084fc` | `water`, `earth` | 九霄雷链 · 感电抽搐（`shocked`） |
| `void` | 虚空 🌀 | `0x818cf8` | `metal`, `fire` | 黑洞吸聚 · 空间坍缩 |

- Boss 弱点映射 `getWeaknessElement()`：`fire→water`、`wood→metal`、`earth→wood`、`water→thunder`、`metal→fire`。

---

## 二、 288 格零 GC 五行灵脉场域（`core/elementalField.ts`, 670 L）

### 2.1 空间布局与 1.15 KB GPU 纹理契约
- 世界覆盖范围：`x ∈ [-18, 30]`（宽 48）、`z ∈ [-12, 12]`（深 24），按 `2.0 × 2.0` 划分为 **`24 × 12 = 288` 格**。
- 6 条预分配 `Float32Array(288)`：`ice`、`fire`、`thunder`、`poison`、`flash`、`reactCd`，加 1 份 `Uint8Array(288 * 4)` = **1.15 KB** RGBA `THREE.DataTexture`。
- **通道编码**：`R = fire`、`G = ice`、`B = thunder`、`A = max(poison * 0.7, flash)`。
- **坐标对齐不变量**：纹理 `flipY = false`，`packGpuBytes()` 写入 `texRow = FIELD_ROWS - 1 - row`，使挂载于 `(6, 0.068, 0)` 的 `PlaneGeometry(48, 24)`（绕 X 旋转 `-PI/2`）默认 UV 与世界 `(x, z)` 精确 1:1 映射。
- **每格衰减速率（/秒）**：`ice 0.21`、`fire 0.29`、`thunder 1.25`、`poison 0.23`、`flash 2.75`；同格反应冷却 `REACTION_COOLDOWN_SEC = 0.5s`。
- **当前局限（2.0 升级口）**：`paintCircle()` 目前仅写入 `water / fire / thunder / wood`，`metal / earth / void` 为 no-op；`docs/04` & `docs/05` 规划新增第二张 `1.15 KB` `FieldTexB`（`R=metal, G=earth, B=void, A=flash`），在不增加 Ground DrawCall 的前提下补全七行场域与五行相生 5 链。

### 2.2 零 GC 复用约束（关键防 Bug 红线）
`sampleAt()` 与 `tryTriggerFieldReaction()`（及其返回的 `arcPoints`）均指向引擎内部复用对象——调用方必须立即消费或复制到环形队列（如 `engine.ts#enqueueDeferredCausal`），**绝不可跨帧保留引用**！

---

## 三、 因果 2.0 引擎：两档 ICD、三轨 7 大反应、四大共鸣与多跳调度器（Round 11 已实装）

### 3.1 元素量、ICD 与双权重破盾（`core/elementalGauge.ts`, 330 L）
- **强弱元素量与不对称消耗**：`STRONG_GAUGE_UNITS = 1.0U`、`WEAK_GAUGE_UNITS = 0.35U`；顺向连打消耗 `0.40U`（允许强冰原稳定承受 2–3 波超导/碎冰）、强克制破盾消耗 `0.85U`。
- **零 GC 两档 ICD（`ElementalIcdTracker`）**：扁平 `608 × 8` TypedArray（600 小怪 + 1 大妖槽 × 8 技能槽）；`zero_icd`（重招/冰龙/雷链每击必触）vs `standard_3hit`（小飞剑/火域每 `3` 击或 `2.0s` 附着 1 次，保护大招反应底子）。
- **确定性场域染色优先级（`resolveEnchantPriority`）**：同格同时含火+冰返回 `'vaporize_pair'`，否则严格按 **`🔥火 > ❄️冰 > ⚡雷 > 🌿毒`** 判定。
- **双权重抗膨胀破盾（`computeBossShieldDamage`）**：`70%` 机制元素量削盾 + `30%` 伤害转化（单次上限 `24%` 护盾），保证大妖博弈稳定在 `10–18s`。
- **反应产灵珠充能**：每次高阶反应/灵丹爆破额外产 `2` 颗亮金「天道灵珠」（零新增 DC 复用 `xpMesh`），充能 Q 大招与灵塔。
- **四大同源双元素共鸣（`detectDualElementResonances`）**：
  - `res_metal` 双金：暴击 `+18%`、破甲 `+15%`
  - `res_fire` 双火：伤害 `×1.18`、灼烧时长 `+1.5s`
  - `res_water` 双冰：暴击 `+15%`、冻结暴伤 `+30%`、冰域减速 `+15%`
  - `res_thunder` 双雷：剑心充能 `×1.25`、反应额外 `+1` 灵珠、全冷却 `-0.12s`

### 3.2 三轨 7 大元素化学反应（`content/reactions.ts`, 267 L）

按优先级顺序匹配（`superconduct_shatter` 优先于 `ice_shatter`）：

| 优先级 | Reaction ID | 名称（赛道） | 配方 | 倍率 | 半径 / 溅射 | 附加状态、消耗与二阶机制 |
| :-: | :--- | :--- | :--- | :-: | :-: | :--- |
| 1 | `superconduct_shatter` | **⚡❄️ 极寒超导** *(剧变)* | ❄️冻结 + ⚡雷 | `2.25×` | `4.4 / 78%` | `fragile`（+35%/+70%）；8 邻域 BFS 至多 **22 格** |
| 2 | `ice_shatter` | **❄️ 碎冰爆击** *(增幅)* | ❄️冻结 + ⚔️金/⛰️土/🌀虚 | `2.50×` | `3.6 / 68%` | 高击飞（`7.8 / 3.9`） |
| 3 | `vaporize_melt` | **💨 极温蒸爆** *(增幅)* | ❄️冻结 + 🔥火 | `2.35×` | `4.4 / 78%` | `fragile`（5.2s） |
| 4 | `thunder_overload` | **💥 雷火天劫** *(剧变)* | 🔥灼烧 + ⚡雷 | `2.00×` | `5.0 / 92%` | 高击飞 + 劈天雷；BFS 至多 12 格 |
| 5 | `magma_quake` | **🌋 熔岩震爆** *(增幅)* | 🔥灼烧 + ⛰️土/🌀虚 | `2.20×` | `5.5 / 88%` | 裂地弹坑 + 震屏 |
| 6 | `plague_detonate` | **☠️ 业火毒爆** *(剧变)* | 🌿剧毒 + 🔥火/⚡雷/🌀虚 | `2.15×` | `5.4 / 88%` | BFS 至多 14 格毒雾连爆 |
| 7 | `wood_water_bloom` *(Round 11 新增)* | **🌱 青木灵丹** *(灵丹实体)* | 🌿剧毒 + 💧水（冰） | `1.65×` | `4.0 / 72%` | 不消底状态；凝结可见丹丸（上限 **6 颗**、存 `9s`，复用 `xpMesh` 0 DC）：<br>• **雷引「超绽放」**：化 `3` 枚强追踪紫雷爆弹（`1.15×`）；<br>• **火引「烈绽放」**：引发 `6.2m` 业火莲华核爆（`2.35×`） |

- *`DOC-04` v1.1/v1.2 待补*：`FieldTexB`（1.15 KB `metal/earth/void/flash`）+ 其余 4 条五行相生链（木生火/火生土/土生金/金生水）与 4 种二阶反应（雷金磁暴 / 冻土裂变 / 归墟冰涡 / 虚空寂雷）。

### 3.3 零 GC 多跳因果调度环队列（`core/causalScheduler.ts`, 332 L）
- **64 槽预分配 SOA 环队列** + **16 条规则位掩码 `CAUSAL_RULE_BITS`**，彻底展平递归重入；
- **三阶段分帧结算**：Phase 1（相生演化，上限 `4`）→ Phase 2（相克/超导引爆，上限由 `VfxBudgetDirector` `6/5/4/3` 驱动）→ Phase 3（尸爆/天雷/折返，上限 `5`），溢出顺延至下一帧；
- **288 格空间聚变合并**：同帧同格同类反应自动聚变为 1 次大反应，伤害公式 $D = D_{\text{base}} \cdot (1 + 0.35\ln(1+N)) \cdot E$，半径增量 $\min(2.2, 0.35(N-1))$；
- **能量衰减守恒**：$E_{h+1} = E_h \times 0.68$（`CAUSAL_MAX_HOPS = 4`, `CAUSAL_MIN_ENERGY = 0.25`）+ `visitedRuleMask` 数学防环。

---

## 四、 九大跨法术因果联动（`CAUSAL_SYNERGY_CODEX`）

| Synergy ID | 名称 | 触发条件 | 战局质变 |
| :--- | :--- | :--- | :--- |
| `sword_fire` | **🔥⚔️ 剑过火海** | 飞剑经过火域 (`fs.fire > 0.16`) | 飞剑转火、伤害 ×1.6、体积 ×1.35、附灼烧 |
| `sword_frost` | **❄️⚔️ 玄冰剑气** | 飞剑经过冰域 (`fs.ice > 0.16`) | 飞剑转冰、穿透 +1、伤害 ×1.45（Lv.4 冰 ×1.65）、碎冰溅射 |
| `orbit_fire` | **🔥🌀 护体炎剑** | 主角贴近火龙卷 / Lv.4 真火炼丹 | 点燃护体飞剑 6 秒，旋转切割附灼烧与击退 |
| `frost_conduct` | **❄️⚡ 冰面导电** | 雷链/引雷塔命中冰霜道（≥4 格连通） | 全图冰河拉出高压超导链 + 脆弱易伤 |
| `blackhole_fire` | **🌀🔥 黑洞吞火** | 黑洞距火龙卷 `< 7.8` | 拉出橙紫吞噬能量束吞并火域，进化星炎超新星（半径 ×1.45、伤 ×1.8） |
| `tower_assist` | **⛩️⚡ 阵塔协击** | 主角命中带 `conductive`（光栅印记）目标 | 最近灵塔立刻射出高能协击雷束补刀（0.14s ICD） |
| `tri_tower_array` | **🔺⛩️ 三塔诛仙大阵** | ≥3 座灵塔互相连通（距离 ≤19.5） | 升起紫金三角阵面高频灼烧 + 每跳削 Boss 护盾至多 6% |
| `domain_echo` | **☯️✨ 剑域回响** | 站立于八卦剑域内施法 | 35%（升级后 100%）概率额外回响一轮副飞剑/副雷链 |
| `domino_corpse` | **💣⛓️ 连环尸爆** | 带 `on_kill_explode` 法术击杀 | 0.13s 延迟引爆并向下传递至 `maxCorpseDepth` 层（每帧上限 5 次） |

---

## 五、 四档阶梯式因果连击与天道异象（`content/fusions.ts` + `engine.ts`）

- **伤害曲线（`computeCausalDamageMult`）**：`0–4` 每连 +3% → `5–14` 15%..33% → `15–29` 35%..58% → `30–49` 60%..88% → `50+` 封顶 **+90%**（连击上限 99，4.8s 无新因果重置；同类因果 ICD `0.38s`、全局节流 `0.16s`）。
- **四档异象**：
  1. **5 连击 · 🌊 灵气涌潮**：全屏吸晶 + 全槽冷却 `-0.45s`；
  2. **15 连击 · ⚡ 法则共鸣**：中场 `(6, 0)` 降下主导元素法则光柱 + 涂抹 6.5m 灵脉场 + 刷新全塔冷却 + 回复 10% 阵/主角血；
  3. **30 连击 · ☯️ 因果改写**：6 秒「万法通明」——全法术自动附加互补主导元素，高频双反应；
  4. **50 连击 · 🌩️ 鸿蒙天劫**：清空全部 Boss 红圈、降下 4 柱金色天道审判雷柱、削掉 Boss **25% 护盾**并直接掉落 **+5 灵石**。
