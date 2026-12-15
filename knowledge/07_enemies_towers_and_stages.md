---
id: kb-07-enemies-towers-and-stages
title: 07 · 敌怪生态、五行 Boss、30 章数值架构与百层剑塔模块
module: enemies-towers-stages
sources:
  - src/xianxia/core/balanceFormulas.ts
  - src/xianxia/content/stages30.ts
  - src/xianxia/content/enemies.ts
  - src/xianxia/content/elements.ts
  - src/xianxia/core/elementalGauge.ts
  - src/xianxia/meta/cultivationRealm.ts
  - src/xianxia/meta/dungeons.ts
  - scripts/sim-balance.ts
version: 0.14.0
tags: [enemies, bosses, stages30, numerical-architecture, tower100, elements-7x7, sim-balance]
---

# 07 · 敌怪生态、五行 Boss、30 章数值架构与百层剑塔模块

> 返回总索引：[[README]] · 关联模块：[[01_architecture_core]] · [[03_causality_and_elements]] · [[08_meta_commercial_ui_platform]]

---

## 一、 7×7 完整闭环克制矩阵与三轨元素反应平权（`content/elements.ts` + `core/elementalGauge.ts`）

- **修复雷/虚空 Boss 克制死角**：补齐 7×7 `ELEMENT_COUNTER_MATRIX` 与 `getWeaknessElement()`：
  - **九尾天狐（雷）** → 主弱 `⛰️土 (1.35×)` / 副弱 `🌿木 (1.25×)`，且 `极寒超导` 与 `极限闪避反斩` 均计入克制破盾。
  - **烛阴（虚空）** → 恒弱 `⚡雷 (1.35×)` / `⚔️金 (1.25×)` / `🌀虚空 (1.30×)`，且昼夜轮转动态切换弱点（昼弱 `💧水` / 夜弱 `⚡雷`）。
  - **玄铁石傀 / 饕餮（土）** → 主弱 `🌿木 (1.35×)`，同时 `⚡🔥雷火超载` 享有 `2.0×` 机制破盾破霸体（防死锁）。
- **三级分层克制（`getTieredElementMultiplier`）**：
  - **普通小怪**：主克 `+25%` / 副克 `+15%`；Ch.1–5 免抗性惩罚（`1.0×`），Ch.6–15 `0.90×`，Ch.16+ `0.82×`；任意元素反应直接破抗。
  - **精英妖将**：主克 `+35%` / 副克 `+20%`；Ch.1–5 `0.92×`，Ch.6+ `0.80×`（【脆弱】或反应可抵消）；**Ch.11+ 携带 30% 元素护膜**，克制/反应 `2.2×` 碎膜。
  - **守关大妖**：护盾比统一锚定 `[34.0% ~ 35.3%]`，全部 9 大妖 `baseHp` 归一化至 `6,800–8,500` 区间（Ch.1 `1.16万/0.40万` → Ch.30 `320万/110万`）。
- **三轨反应统一挂钩攻击底盘（`computeTrackReactionDamage`）**：
  - **增幅型**（碎冰/蒸爆/熔岩）：收敛局外反应乘区权重为 `0.65` 防二次方核爆；
  - **剧变型**（极寒超导/雷火天劫/业火毒爆）与 **种子绽放型**（青木灵丹）：引入 `metaAtkBase × sqrt(inRunGlobalMult)`，Ch.1→Ch.30 与增幅流保持 `0.83–1.33` 1:1 竞争力。

---

## 二、 10 类山海经妖魔生态与波次配比（`content/enemies.ts`）

- 保留原有 8 类山海经妖魔（`crimson_imp` / `shadow_runner` / `venom_crawler` / `crimson_brute` / `bi_fang_spark` / `fei_yi_frost` / `qiong_qi_raider` / `xuan_gui_shell`），新增 2 类中后期生态功能怪（复用 4×2 精灵图集，0 新增 DC）：
  - `spirit_bloom_flower`（**噬灵妖花** · Ch.16+ 万毒灵森）：周期 `3.8s` 为周边妖潮回血 `6%`，灼烧可禁疗；
  - `void_rift_stalker`（**虚空裂隙使** · Ch.26+ 混沌归墟）：周期 `3.4s` 虚空闪现突袭，感电可截断。
- **5 波节拍与角色占比（`getStageWaveSpec` + `pickWeightedArchetype`）**：
  - W1 (`35s`, 密度 `24`, 炮灰 `72%`, 功能 `0%`) → W2 (`45s`, `72`) → W3 (`55s`, `115`, 中段 Boss) → **W4 (`60s`, `220`, 韧性 `1.55 < W3 1.68` 刻意打造无双清屏泄洪高潮)** → W5 (`70s`, `175`, 终关 Boss；Ch.10 & Ch.30 为双王压境)。
- **画质密度补偿（`computeQualityDensityProfile`）**：`high` (`240/280`, `1.00×`)、`medium` (`190/220`, 刷速 `×0.85` / 血量经验 `×1.18`)、`eco` (`145/170`, 刷速 `×0.70` / 血量经验 `×1.42`)，各画质总 EHP 守恒（`0.99–1.00×`）。
- **波次经验软帽（`computeWaveXpDropChance`）**：按波次经验预算 `WAVE_XP_BUDGETS = [50, 130, 112, 363, 622]` 动态调节掉率（欠产 `55%` / 正常 `36%` / 溢出 `10%`），消除马太效应。

---

## 三、 6 大秘境 × 5 章 = 主线 30 章 & 4 大副本统一标尺（`content/stages30.ts` + `core/balanceFormulas.ts`）

- **严格单调阶梯累乘曲线（爽 3 卡 1）**：`1.00× (Ch.1) → 1.89× (Ch.4 首卡) → 3.03× (Ch.6 破冰) → 6.57× (Ch.10 双王) → 13.38× (Ch.14 寒渊) → 28.44× (Ch.18 毒泽) → 43.18× (Ch.20 化神) → 64.97× (Ch.22 青丘) → 110.73× (Ch.25 剑冢) → 277.36× (Ch.30 昼夜烛阴)`；保留 `stage_qingyun ~ stage_chaos` 与 `stage_1..6` 旧档平滑兼容。
- **动态山门承压 & 防秒杀 I-Frame**：`M_gateDmg(c) = 1 + 0.35(c-1) + 0.018(c-1)^1.85`（`1.00× → 20.29×`），配合 `0.08s` 单帧撞门无敌帧，从 Ch.1 到 Ch.30 始终维持 `32–44` 下失守张力。
- **自适应 Boss 韧性软帽（`computeAdaptiveBossCap`）**：按战力比 `R = playerPower / recPower` 三档松绑：`R < 1.35`（4% / 8.5%/s / ×0.14）→ `1.35 ≤ R < 2.20`（8% / 18%/s / ×0.35）→ `R ≥ 2.20`（完全解除限流）。
- **四大副本同步重校准（`meta/dungeons.ts`）**：
  - **通天剑塔 100 层**：4 段指数 + 逢 5 层镇塔大妖 `×1.15`（F1=`1×` → F25=`17.46×` → F50=`114.13×` → F75=`319.22×` → F100=`811.01×`），首通掉落紫/橙/红/至尊道纹。
  - **妖王试炼 8 档榜**：`凡阶(0) → 玄阶(2万) → 地阶(8万) → 天阶(25万) → 化神(80万) → 仙尊(250万) → 鸿蒙(800万) → 混沌榜(2500万+)`。
  - **灵脉矿洞**：动态贴合最高已通章节 `0.42 × M_hp(max(1, C-1))`。
  - **无尽渡劫**：W6+ 叠加 `2.15 × 1.22^(w-5)` 指数软收口。

---

## 四、 D1 → D30 局外 4 独立乘区扩容与自动化校验（`meta/*` + `scripts/sim-balance.ts`）

- **6 大局外系统扩容**：宗门心法 `Lv.30`（`+180%` 攻 / `+600` 血 / `-20%` CD / `+120%` 反应）、本命法宝 `Lv.60 / 7品`、护法灵兽 `8 只`（4 常驻 + 4 赛季限定，5 档羁绊）、灵脉道纹 `12 机制词条`（新增 `因果暴百` / `玄冰蚀骨` / `破罡真意` / `五行洞玄` / `因果回流`）、**9 阶境界渡劫系统**（`meta/cultivationRealm.ts`，主线通关自动突破，最高 `×1.72` 独立底盘）。
- **一键无头数值仿真**：运行 `npm run sim:balance`（`scripts/sim-balance.ts`）校验全部 6 大闭环维度（9 Boss 防死锁、三轨反应平权、D1→D30 4 流派 TTK 热力图、画质守恒、百层剑塔、经济产销）。
