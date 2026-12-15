---
id: kb-index
title: 《万法归宗》本地分模块知识库总索引
version: 0.19.0
updated: 2026-12-15
scope: whole-repository
tags: [index, architecture, knowledge-base, wanfa-guizong, route-a, native-zero-dom, wave1-art, atmosphere, vfx-v2, stages30]
---

# 《万法归宗》本地分模块知识库（Local Modular Knowledge Base）

> **定位**：面向开发者与 AI 协作代理的 **代码事实单一真理源（Code-Verified Single Source of Truth，已同步至 v0.19.0：路线 A 站桩镇山 + 9:16 原生零 DOM + Wave 1 全量 AI 视觉资产 + 7 柱清朗氛围 + 苍龙/神剑/电弧 v2 重构）**。  
> 与 [`docs/`](../docs/) 的区别：`docs/` 存放商业化战略、M0→M5 路线图与前瞻策划案；本 `knowledge/` 知识库严格以 **当前 `src/` 实机源码** 为基准，按业务与技术边界拆分为 **8 大实机模块 + 2 份技能特效与修仙文化设计圣经（`05` / `09`）**，并显式标注「已实装代码」与「未实装前瞻」的边界，杜绝改错文件或误用过期接口。

---

## 一、 模块地图与快速索引

| 模块文档 | 覆盖源码路径 | 核心职责与速查场景 | 状态 |
| :--- | :--- | :--- | :---: |
| [**01 · 核心架构与主循环**](./01_architecture_core.md) | `src/{main,main-minigame}.ts` · `engine.ts` · `core/{types,eventBus,spatialGrid,vfxBudgetDirector,feelTelemetry,balanceFormulas}.ts` | **双端入口（Web + 9:16 原生零 DOM）**、**Wave-0 路线 A 站桩镇山单手交互**、紧致零 GC 池、L0–L3 稳帧导演、18 项爽点 SDK | **v0.19.0 同步** |
| [**02 · 技能体系与四层晋升**](./02_skills_and_evolution.md) | `content/{spells,swordArchetype,fusions,upgrades}.ts` · `core/spellRegistry.ts` | 10 载体、4 定位标签、**9 大 Lv.3 分支（含万剑归宗）**、**5 大合道超武**、38 张升级卡 | 已实装同步 |
| [**03 · 五行灵脉与因果引擎**](./03_causality_and_elements.md) | `content/{elements,reactions}.ts` · `core/{elementalField,elementalGauge,causalScheduler,dantianCircuit}.ts` | **288 格七行双 `DataTexture` 灵脉场 2.0**、丹田周天回路、因果 2.0（两档 ICD / 三轨 7 反应 / 4 共鸣 / 64 槽多跳聚变） | 已实装同步 |
| [**04 · 3D 渲染管线、氛围与 PBR 特效**](./04_vfx_and_shaders.md) | `render/{atmosphere,assets,shaders,textures,vfx,instancedPools,vfxGeometry,vfxSculptedModels,vfxRedesigned}.ts` · `scene.ts` | **7 柱 GPU 氛围与清朗光照**、19 套着色器、4 颗 MatCap、**AI 龙鳞/大马士革剑钢/狂草飞白/裂地/电弧 PBR 管线**、20:1 东方苍龙与全系汉剑雕塑 | **v0.19.0 同步** |
| [**05 · 技能特效规划、组合特征与重设计**](./05_skill_vfx_and_combo_design.md) | `render/{vfxSculptedModels,vfxRedesigned}.ts` · `vfx-preview.html` · `.agents/skills/vfx-art-director/` | 视觉分级语法、7 元素基因、组合视觉特征矩阵、8 项重设计、3D 检阅台与 **Round 19–21 苍龙/神剑/电弧/去原语化定稿台账** | **v0.19.0 同步** |
| [**06 · 万法参悟台 · 残卷寻道 BD**](./06_ai_forge_and_ugc.md) | `dao/{daoRecipes,daoBalance,daoEngine}.ts` · `uiDaoPavilion.ts` · `core/codex.ts` | 三槽印记参悟、冷热罗盘、12 秘传配方 × 24 Lv.3 分支、Lv.1 DPS 预算守恒与藏经阁玉简 | 已实装同步 |
| [**07 · 敌怪生态、30 章数值与百层剑塔**](./07_enemies_towers_and_stages.md) | `core/balanceFormulas.ts` · `content/{stages30,enemies,elements}.ts` · `meta/{cultivationRealm,dungeons}.ts` · `scripts/sim-balance.ts` | **7×7 完整克制**、**三轨反应攻击底盘**、**6 大秘境×5 章=30 章（含 v1_lite 前 10 章校验）**、100 层剑塔、9 大山海经 Boss 与 `npm run sim:balance` | 已实装同步 |
| [**08 · 局外养成、商业化、双端 UI 与平台**](./08_meta_commercial_ui_platform.md) | `meta/*` · `platform/*` · `ui*.ts` · `uiCanvas/*` · `ui/uiAtlas*.ts` · `scripts/build-minigame.mjs` | **9:16 原生零 DOM Canvas UI + 9-Slice 图集 + 楷体金箔 Logo**、纯 IAA 12 规则合规锁与 **1.94 MB 主包 + 2 分包实测** | **v0.19.0 同步** |
| [**09 · 修仙文化技能体系与特效创意圣经**](./09_xianxia_culture_and_skill_vfx_codex.md) | `knowledge/05` · `docs/04–06` · `ai/secretMantras.ts` · `render/{textures,shaders,vfxGeometry}.ts` | 典籍/标杆采集地图、敦煌三段色板、37 项总监评审蓝图、30 真言→10 文化母题映射与 T0–T4 混战法则 | 总监审定 v2.0 |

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

## 四、 全项目不可突破的 6 条工程铁律（Invariants）

1. **热路径零 GC（Zero-GC Scratch Objects）**：`elementalField.sampleAt()`、`elementalField.tryTriggerFieldReaction()`、`screenToBattlefield()`、`computeAllMetaBonuses()` 均返回或复用**模块级对象**，严禁在 60FPS 热循环里产生堆分配。
2. **微信/抖音三包包体红线**：`dist-minigame/` 主包严控 **`<= 2.00 MB` 快开目标**（平台硬上限 4.00 MB，当前实测 **`1.94 MB`**），`subpackages/vfx_pbr`（`1.68 MB`）与 `subpackages/meta_art`（`0.39 MB`）均 **`< 2.00 MB`**；所有新增重型贴图必须入分包，严禁塞入主包。
3. **Three.js r187 WebGL2 铁律**：所有 `transparent + DoubleSide` 材质必须加 `forceSinglePass: true`；GLSL `pow()` 底数必须用 `max(0.0001, ...)` 防 NaN；异步贴图由 4×4 占位升级高分辨率前必须先 `tex.dispose()` 释放不可变 `texStorage2D`。
4. **原生零 DOM 与纯中文边界**：`src/main-minigame.ts` 与 `src/xianxia/uiCanvas/*` 严禁任何 DOM 引用，且严禁对 `mainCanvas` 调用 `getContext('2d')`；全部用户可见文案保持 100% 纯中文国潮语境。
5. **纯 IAA 合规与公平锁**：`__IAA_ONLY__ = true`，`build-minigame.mjs` 12 规则扫描确保主包 0 内购违禁词；`take_all_upgrades` 在 Lv.3 分道与禁忌誓约弹窗强制禁用；首章首局无条件免体力。
6. **资产目视 QA 纪律**：任何 AI 生成或烘焙贴图在挂载前，必须输出 `#0f172a` 暗底联系表逐项验收；中文字体主标题/篆印严禁 AI 自由手绘，必须走 Python 系统楷体（`simkai.ttf`）精准渲染。

---

## 五、 代码实装 vs 前瞻规划状态总表（Anti-Drift Table · v0.19.0）

| 能力项 | 策划/计划归属 | 当前源码（v0.19.0）真实状态 |
| :--- | :--- | :--- |
| 30 章 6 秘境数值、7×7 克制、9 大山海经 Boss、百层剑塔、8 灵兽、6 槽 60 重法宝、万法参悟台残卷 BD | `docs/02` / `06` / `knowledge/07` | ✅ **全量实装并通过 `sim:balance` & `sim:balance:v1` 6/6 校验** |
| **9:16 原生零 DOM 微信/抖音小游戏引擎**（`main-minigame.ts` + `uiCanvas/*` + `wxAdapter.ts` + 双分包 + Pure-IAA 扫描） | `docs/03` M1 门禁 | ✅ **已全量落地（主包 1.94 MB <= 2.00 MB）** |
| **Wave-0「路线 A 站桩镇山」核心交互**（单血条护山气血、全球经验磁吸、射线点奇遇/集火准星/3D 拖拽放塔、剑意破招） | `ai_visual_asset_upgrade_plan` Wave-0 | ✅ **Web + 9:16 原生双端已全量实装** |
| **Wave 1 全量 AI 视觉资产与 UI 门面**（14 张 AI 母版 + `ui_core_atlas.webp` 9-Slice/图标 + 楷体金箔 Logo + 9:16 闪屏 + 4 颗 MatCap + 战斗水墨笔触 + 法相虚影 + Boss 预警条） | `ai_visual_asset_upgrade_plan` Wave 1 | ✅ **100% 烘焙验收并双端挂载** |
| **7 柱 GPU 动态氛围引擎 + 明朗仙山光照提亮校准**（`atmosphere.ts`：体积天光/云岚/灯火/护山结界/灵尘/落叶/去黑化调色） | 视觉与氛围专项 | ✅ **Web + 9:16 原生双端已全量实装** |
| **苍龙（告别胖头鱼）+ 剑系全线升维 + 技能贴图 v2（龙鳞/大马士革钢/狂草飞白/裂地/电弧）+ 残余裸几何清零** | `vfx-art-director` 专项 | ✅ **已全量落地并通过暗底 QA 与双端构建门禁** |
| **Wave 2 商店宣发外置物料**（1024² App 图标、16:9/9:16 横幅、宣传截图、分享卡片 — 不入小游戏包）与 **Phase 3 `.glb` 外部高模替换** | `ai_visual_asset_upgrade_plan` Wave 2 / Phase 3 | ⏳ **可选待推进（6 处 `.glb` 槽位代码已就绪）** |
| 真机云后端排行榜、真实广告位 `AD_UNIT_IDS` 替换与双人实时联机 | `docs/01` M2–M4 | ⏳ **待接入真机开发者工具与线上环境** |
