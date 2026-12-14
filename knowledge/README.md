---
id: kb-index
title: 《万法归宗》本地分模块知识库总索引
version: 0.12.5
updated: 2026-12-14
scope: whole-repository
tags: [index, architecture, knowledge-base, wanfa-guizong, round12, round13]
---

# 《万法归宗》本地分模块知识库（Local Modular Knowledge Base）

> **定位**：面向开发者与 AI 协作代理的 **代码事实单一真理源（Code-Verified Single Source of Truth，已同步至 Round 12 封板 + Round 13 加固）**。  
> 与 [`docs/`](../docs/) 的区别：`docs/` 存放商业化战略、M0→M5 路线图与前瞻策划案；本 `knowledge/` 知识库严格以 **当前 `src/` 实机源码** 为基准，融合全部并行会话文档（`docs/00–06` 与概念画册），按业务与技术边界拆分为 **8 大实机模块 + 2 份技能特效与修仙文化设计圣经（`05` / `09`）**，并显式标注「已实装代码」与「未实装前瞻」的边界，杜绝改错文件或误用过期接口。

---

## 一、 模块地图与快速索引

| 模块文档 | 覆盖源码路径 | 核心职责与速查场景 | 状态 |
| :--- | :--- | :--- | :---: |
| [**01 · 核心架构与主循环**](./01_architecture_core.md) | `src/main.ts` · `engine.ts` · `core/{types,eventBus,spatialGrid,autoPilot,vfxBudgetDirector,feelTelemetry}.ts` | 60FPS 主循环、三运行模式、紧致零 GC 池、L0–L3 稳帧导演、AI 托管走位、18 项爽点 SDK | Round 13 同步 |
| [**02 · 技能体系与四层晋升**](./02_skills_and_evolution.md) | `content/{spells,swordArchetype,fusions,upgrades}.ts` · `core/spellRegistry.ts` | 10 载体、4 定位标签、**9 大 Lv.3 分支（含万剑归宗）**、**5 大合道超武**、38 张升级卡、DOC-04 前瞻对齐 | Round 13 同步 |
| [**03 · 五行灵脉与因果引擎**](./03_causality_and_elements.md) | `content/{elements,reactions}.ts` · `core/{elementalField,elementalGauge,causalScheduler}.ts` | 288 格灵脉场、**因果 2.0（两档 ICD / 三轨 7 反应青木灵丹 / 4 大元素共鸣 / 双权重破盾 / 64 槽多跳聚变调度器）** | Round 13 同步 |
| [**04 · 3D 渲染管线、着色器与特效池**](./04_vfx_and_shaders.md) | `render/{shaders,textures,vfx,instancedPools,vfxRedesigned}.ts` · `scene.ts` | ACES + 半分辨 Bloom、15 着色器、**8 大单 DC 实例化特效池（`instancedPools.ts` 省 78 DC）**、116–123 DC 实测基准 | Round 13 同步 |
| [**05 · 技能特效规划、组合特征与重设计**](./05_skill_vfx_and_combo_design.md) | `render/vfxRedesigned.ts` · `vfx-preview.html` · `.agents/skills/vfx-art-director/` | 视觉分级语法、7 元素基因、组合视觉特征矩阵、8 项重设计、3D 检阅台与 **特效美术总监评审体系 + 参考寻源库** | 持续演进 |
| [**06 · AI 悟道创法与 UGC 风控**](./06_ai_forge_and_ugc.md) | `ai/{spellProvider,secretMantras,ugcGuard}.ts` · `core/codex.ts` | 双模创法、L2 防保底投毒缓存、10/50 保底、三向炼化、**30 条隐世真言彩蛋库**与藏经阁 | Round 13 同步 |
| [**07 · 敌怪生态、灵塔阵法与秘境**](./07_enemies_towers_and_stages.md) | `content/{enemies,encounters,towers}.ts` | 4 小怪、5 大妖 + **5 条隐藏破局彩蛋**、**6 重秘境双刃地形机关**、**8 动态奇遇 + W2→3 分岔口**、3 类灵塔与三塔大阵 | Round 13 同步 |
| [**08 · 局外养成、商业化、UI 与平台**](./08_meta_commercial_ui_platform.md) | `meta/{runes,artifacts,dungeons,retentionHooks,staminaPatrol,progression}.ts` · `core/{sectMeta,compendium,feelTelemetry}.ts` · `platform/*` · `ui*.ts` | **本命法宝 6 槽 30 重**、道纹 5 合 1、**矿洞+50 层剑塔**、蔡加尼克/天胡/复仇钩子、6 页迷雾图鉴、纯 IAA 锁与 1.79 MB 首包 | Round 13 同步 |
| [**09 · 修仙文化技能体系与特效创意圣经**](./09_xianxia_culture_and_skill_vfx_codex.md) | `knowledge/05` · `docs/04–06` · `ai/secretMantras.ts` · `render/{textures,shaders,vfxGeometry}.ts` | 典籍/标杆采集地图、敦煌三段色板、**37 项全生态（Batch 1+2+Round11/12）总监评审蓝图**、DOC-04 去重合并、**30 真言→10 文化母题映射**、T0–T4 × L0–L3 混战法则、6+1 张 0 KB 纹理与 P0–P2 路线 | **总监审定 v2.0** |

---

## 二、 全项目模块依赖拓扑

```mermaid
flowchart TD
    MAIN["src/main.ts 入口编排"] --> ENGINE["xianxia/engine.ts 3D主循环"]
    MAIN --> UI["xianxia/ui.ts + uiCommercial.ts"]
    MAIN --> PLAT["platform/ minigame · analytics · monetizationConfig"]

    ENGINE --> CORE["core/ types · eventBus · spatialGrid · elementalField · elementalGauge · causalScheduler · vfxBudgetDirector · feelTelemetry · spellRegistry · autoPilot"]
    ENGINE --> CONTENT["content/ elements · spells · swordArchetype · fusions · reactions · upgrades · towers · enemies · encounters"]
    ENGINE --> RENDER["render/ shaders · textures · vfx · instancedPools · vfxRedesigned + scene.ts"]
    ENGINE --> AUDIO["xianxia/audio.ts 程序化音效"]

    UI --> AI["ai/ spellProvider · secretMantras · ugcGuard"]
    UI --> META["meta/ progression · runes · artifacts · dungeons · retentionHooks · staminaPatrol + core/ sectMeta · codex · compendium"]
    UI --> PLAT
    ENGINE --> META

    PREVIEW["vfx-preview.html + src/vfxPreview/"] --> RENDER
    PREVIEW --> CORE
    PREVIEW --> CONTENT
```

---

## 三、 按开发任务快速路由（Task → Module）

| 你要做的事 | 先读这 1–2 个知识模块 | 关键代码入口 |
| :--- | :--- | :--- |
| 新增一个内置法术 / 改技能分支或合道 | [[02_skills_and_evolution]] → [[05_skill_vfx_and_combo_design]] | `content/spells.ts`, `content/fusions.ts`, `core/spellRegistry.ts` |
| 设计或重做某个技能/组合特效、对比预览 | [[05_skill_vfx_and_combo_design]] → [[04_vfx_and_shaders]] | `render/shaders.ts`, `render/vfxRedesigned.ts`, `vfx-preview.html` |
| 扩展修仙文化流派、新技能特效创意或 AI 创法母题 | [[09_xianxia_culture_and_skill_vfx_codex]] → [[05_skill_vfx_and_combo_design]] | `ai/spellProvider.ts`, `render/textures.ts`, `render/vfxGeometry.ts` |
| 扩展元素反应、288 格场域或升级多跳因果 | [[03_causality_and_elements]] → [[01_architecture_core]] | `core/elementalField.ts`, `content/reactions.ts`, `engine.ts` |
| 排查帧率尖峰、GC 抖动或 DrawCall 飙升 | [[04_vfx_and_shaders]] → [[01_architecture_core]] | `render/vfx.ts`, `engine.ts#syncInstancedVisuals` |
| 调整 AI 悟道台提示词、法力护栏或保底 | [[06_ai_forge_and_ugc]] | `ai/spellProvider.ts`, `ai/ugcGuard.ts`, `core/codex.ts` |
| 调关卡波次、Boss 护盾弱点或灵塔数值 | [[07_enemies_towers_and_stages]] | `content/enemies.ts`, `content/towers.ts` |
| 调道纹词条、体力挂机、激励视频或小游戏打包 | [[08_meta_commercial_ui_platform]] | `meta/*`, `platform/*`, `scripts/build-minigame.mjs` |

---

## 四、 全项目不可突破的 5 条工程铁律（Invariants）

1. **热路径零 GC（Zero-GC Scratch Objects）**：`elementalField.sampleAt()`、`elementalField.tryTriggerFieldReaction()`、`autoPilot.solve()`、`computeAllMetaBonuses()` 均返回**模块级复用对象**，调用方必须当帧读取/浅拷贝，严禁长期持有引用。
2. **微信/抖音首包红线**：`dist-minigame/` 软红线 **2.80 MB**、平台硬上限 **4.00 MB**（`scripts/build-minigame.mjs` 自动检测）。预览页 `vfx-preview.html` 仅通过 Vite Dev 挂载，**零字节污染正式小游戏包**。
3. **防白屏过曝（Bloom 阈值 0.85）**：地面大面积场域、冰浪与蒸汽云**严禁使用 `AdditiveBlending`**，必须走 `NormalBlending` 复合，仅让核心剑锋、雷芯、高光粒子触达 Bloom 阈值。
4. **纯 TS 与 DOM 边界隔离**：`platform/*`、`core/*`、`content/*`、`ai/*`、`meta/*`（除 `elementalField.ts` 持有 `THREE.DataTexture` 外）均为零 DOM 纯 TS；DOM 仅存在于 `main.ts`、`ui.ts`、`uiCommercial.ts` 与 `render/textures.ts`（`document.createElement('canvas')`）。
5. **合规与公平锁**：版号落地前 `MONETIZATION_MODE` 锁定 `'iaa_only'`（隐藏全部 IAP SKU）；`take_all_upgrades` 在 Lv.3 分道弹窗及含禁忌誓约的升级弹窗中强制禁用；第一章首局（`runsPlayed === 0`）无条件免体力。

---

## 五、 代码实装 vs 前瞻策划文档差异速查（Anti-Drift Table · Round 13 同步）

| 能力项 | 策划文档归属 | 当前源码（Round 12 封板 / Round 13 加固）真实状态 |
| :--- | :--- | :--- |
| Lv.3 分道 + Lv.4 因果铸印 + Lv.5 分支圆满 + Lv.6+ 化境 + 4 合道 + AI 三向炼化 + 4 档因果异象 | `docs/04` v1.0 | ✅ **Round 10 已实装** |
| 纯 IAA/Hybrid 双轨、32 条 BI 埋点、UGC 风控与 10/50 保底、自动托管、道纹 5 合 1、闭关挂机、7 日签到 | `docs/02` / `03` | ✅ **Round 10 已实装，Round 13 防刷加固**（原生去 DOM 与云后端待 M1+） |
| **4 大实例化特效池（省 78 DC）、`VfxBudgetDirector` L0–L3、因果 2.0（两档 ICD / 7 反应青木灵丹 / 4 共鸣 / 64 槽多跳聚变）、`sword_myriad` 万剑归宗三分支 & 第 5 合道** | `docs/05` Pack A/B/C | ✅ **Round 11 已全量实装**（横屏 116–123 DC / 竖屏 105–116 DC） |
| **6 重秘境双刃地形机关、8 动态奇遇 + W2→3 分岔口、5 大妖隐藏破局、6 页迷雾图鉴、30 条隐世真言、本命法宝 6 槽 30 重、矿洞+50 层剑塔、蔡加尼克/天胡/复仇钩子、18 项爽点 SDK** | `docs/06` + `docs/02` | ✅ **Round 12 已实装，Round 13 修复剑塔软锁/缓存投毒/天胡扫牌联调**（首包 1.79 MB） |
| **37 项修仙文化技能特效总监评审圣经（敦煌三段色板 + 6+1 张 0 KB 纹理 + `vfxGeometry.ts` + 30 真言→10 文化母题 + T0–T4 法则）& 首批 4 张参考板** | `knowledge/09` + `vfx-art-director` | 🎯 **立项评审已闭环，待启动 P0 实机底座与 Round-2 视觉换血**（`vfx-preview.html` 已就绪） |
| 288 格七行双 `DataTexture` 场域（`FieldTexB`）、其余 4 条五行相生链 & 4 二阶反应、丹田周天 2 线回路、`DOC-04` 空间拓扑/时间逆转/活体器灵、原生微信去 DOM 与双人实时联机 | `docs/04` v1.1–v2.0 + `docs/01` M1–M4 | ⏳ **前瞻规划中**（创意视觉蓝图已在 `knowledge/09` 完成去重合并） |
