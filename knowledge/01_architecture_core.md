---
id: kb-01-architecture-core
title: 01 · 核心架构、60FPS 主循环与零 GC 底层模块
module: core-engine
sources:
  - src/main.ts
  - src/main-minigame.ts
  - src/xianxia/engine.ts
  - src/xianxia/core/types.ts
  - src/xianxia/core/eventBus.ts
  - src/xianxia/core/spatialGrid.ts
  - src/xianxia/core/vfxBudgetDirector.ts
  - src/xianxia/core/feelTelemetry.ts
  - src/xianxia/core/balanceFormulas.ts
version: 0.19.0
updated: 2026-12-15
tags: [engine, main-loop, route-a, native-zero-dom, spatial-grid, event-bus, vfx-budget, feel-telemetry, zero-gc, performance]
---

# 01 · 核心架构、60FPS 主循环与零 GC 底层模块

> 返回总索引：[[README]] · 关联模块：[[02_skills_and_evolution]] · [[03_causality_and_elements]] · [[04_vfx_and_shaders]]

---

## 一、 双端启动入口与模块装配（`src/main.ts` + `src/main-minigame.ts`）

项目现已实现 **Web 完整版** 与 **9:16 原生零 DOM 微信/抖音小游戏版** 双入口同源编译：
1. **Web 入口（`src/main.ts`）**：绑定 `#gl-canvas`（WebGL）、`#hud-canvas`（2D 飘字叠加层）、`#ui-layer`（DOM HUD 与弹窗），装配 `XianxiaUiController`、`Xianxia3DEngine(..., autoStart = false)`、`CommercialUiController` 与 `DaoPavilionUiController`。
2. **原生零 DOM 入口（`src/main-minigame.ts` + `vite.minigame.config.ts`）**：面向微信/抖音 `wx.createCanvas()` 单画布环境，严禁任何 `document/DOM` 访问与对 `mainCanvas` 调用 `getContext('2d')`；由 `CanvasUiManager` 在离屏 2D 画布绘制全部 9:16 竖屏大厅/HUD/弹窗并作为正交纹理 1-DC 合成叠加到 WebGL 帧尾；内置本地预览入口 `minigame-preview.html`。
3. **生命周期与上下文恢复**：监听 `platform.onLifecycle({ onHide: () => engine.setPaused(true) })` 与 `webglcontextlost/restored` 自动挂起/恢复渲染，上报 `app_launch`；引擎内二倍速实际时间倍率为 **`1.65×`**（防高频帧步跳穿碰撞）。

---

## 一之二、 Wave-0「路线 A 站桩镇山」核心战斗交互模型（`engine.ts` + `scene.ts`）

为彻底适配 9:16 竖屏单手操作并放大「策略布阵 + 割草爆屏」爽感，Wave-0 将核心操作升级为 **站桩镇山（Route A）**：
- **仙尊稳守山门八卦高台**：主角固定镇守于 `routeAHeroX = -15.0, routeAHeroZ = 0`，彻底移除 WASD/虚拟摇杆滑动与自由镜头跟随（`updateCamera()` 全程锁定防晕屏，仅保留受击微震）；6 秒太极剑心大招期间，身后升起金色法相虚影（`hero_dharma_avatar.png`）。
- **单血条「⛩️ 护山气血」**：`gateHp` 与 `heroHp` 合并为唯一权威气血条，降低战斗心智负担。
- **全局经验晶核自动磁吸**：经验晶核散落 `0.35s` 后自动全图吸附回流，无需走位捡球。
- **单手零 GC 战场射线交互（`screenToBattlefield`）**：
  - 点击奇遇节点（灵泉 / 聚灵阵 / 精英宝箱 / 赏金妖童等）→ 立即牵引金色灵气光束瞬时/加速夺取；
  - 点击 Boss / 小怪 / 地面 → 锁定 **3D 金色集火准星（`focusReticle`）**，偏置主神通索敌方向；
  - 按住灵塔按钮拖拽（`beginTowerDrag / updateTowerDrag / commitTowerDrag`）→ 实时展示 **3D 半透明落位虚影环（`towerGhost`）** 精准落子，轻点则智能部署至中场；
  - 原冲刺/空格键转为定点 **「⚡ 剑意破招」** 书法剑波，完整保留 `perfectDashBuffLeft`、`on_dash_cast` 触发及剑魔/九尾狐隐藏破招反制。

---

## 二、 统一类型契约（`src/xianxia/core/types.ts`, ~947 L）

`types.ts` 是全项目零循环依赖的契约层（Round 11–12 持续演进），定义了：
- **核心枚举**：`ElementType`（7）、`SpellCarrier`（10）、`TrajectoryBehavior`（**5**：追加 `seek_chain`）、`SpellTrigger`（5）、`SpellModifier`（6）、`StatusEffectType`（6）、`TowerKind`（3）、`QualityPreset`（3）、`CoreSlotKey`（4）、`SkillBranchId`（**9**：追加 `sword_myriad`）、`CursedOathId`（4）、`SpellRank`（5）、`FusionRecipeId`（**5**：追加 `fusion_myriad_thunder`）、`Lv4ImprintId`（5）、`TranscensionAffixId`（4）、`CausalSynergyId`（10）、`UpgradeArchetype`（5）、`IcdGroup`（`standard_3hit | zero_icd`）、`ReactionTrack`（`amplifying | transformative | seed_bloom`）、`SkillRoleTag`（`on_field | off_field | primer | detonator`）。
- **核心接口**：`SpellSpec`、`EquippedSpellSlot`、`CombatContext`、`UpgradeBuildState`、`UpgradeSpec`、`UpgradeApplyContext`、`GameHudSnapshot`、`BossHudInfo`、`SpellSlotHud`、`StageForkOption`、`DynamicEncounterSpec`。
- **展示常量**：`TRIGGER_LABELS`、`TRAJECTORY_LABELS`、`ARCHETYPE_LABELS`、`SKILL_ROLE_LABELS`、`REALM_NAMES`（10 大境界：炼气一层 → 大罗金仙）。

---

## 三、 引擎核心状态、实体池上限与画质预设（`src/xianxia/engine.ts`, 8,683 L）

### 3.1 预分配实体对象池预算（Round 11–13 已全量紧致零 GC 化）

| 对象池 / 渲染实体 | 上限常量 | 渲染载体 | 说明 |
| :--- | :---: | :--- | :--- |
| 敌怪小兵 (`minions`) | `MAX_MINIONS = 600` | 3 个 `InstancedMesh`（2×2 精灵图集 + 地面影 + 8 面低模 `OctahedronGeometry(0.86,0)` 冰笼） | 单 DC 精灵合批 + 紧致写入 `mesh.count = activeCount` + 手写 16-float 矩阵直写 |
| 碎裂残片 (`debris`) | `MAX_DEBRIS = 520` | `InstancedMesh`（四面体） | 死亡与陨石碎裂物理溅射，紧致 `mesh.count` |
| 经验晶核 / 灵珠 / 青木灵丹 (`xpGems`) | `MAX_XP = 420` | `InstancedMesh`（八面体，零新增 DC 复用） | 磁吸拾取 + 反应产「天道灵珠」+ 「青木灵丹」种子实体（上限 6 颗） |
| 飞剑投射物 (`projectiles`) | `MAX_PROJECTILES = 340` | `InstancedMesh`（雕塑低模仙剑） | `hitIds: Int16Array(12)` 零 GC 替代 JS `Set`；含 `seek_chain` 5 标量悬剑追踪字段 |
| 阵法灵塔 (`towers`) | `MAX_ACTIVE_TOWERS = 5` | 独立 3D+Sprite 组 | 双塔距离 `≤ 19.5` 连光栅，3 塔闭环成最多 2 个三塔大阵 |
| 因果调度环队列 (`CausalScheduler`) | `CAUSAL_QUEUE_CAPACITY = 64` | 预分配 SOA 环缓冲（`causalScheduler.ts`） | 三阶段分帧结算（相生≤4 / 相克受 `VfxBudgetDirector` 控制 / 派生≤5）+ 288 格空间聚变合并 |
| 飘字投影池 (`projectedPopPool`) | 预分配复用 | 2D HUD Canvas（Round 13） | 预缓存 `pop.cachedWidth` 消除每帧 `measureText`，零每帧堆分配 |

### 3.2 三档画质预设 + 四档 P99 稳帧导演（`VfxBudgetDirector`, 238 L）

持久化键 `wanfa_quality_preset`（`high / medium / eco`），叠加 Round 11 上线的 **`src/xianxia/core/vfxBudgetDirector.ts`** 滞回防抖稳帧导演：

| 水位 | 名称 | 升档压载触发 | 恢复防抖条件 | `particleScale` | 子剑丝带 | Bloom | 帧因果上限 | 飘字上限 | 玩家非阻塞提示 |
| :-: | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| **L0** | 全效流光 | →L1: `P99 ≥ 14.0ms / 1.2s` | — | `1.00` | ✅ (`high`) | ✅ | `6` | `32` | 无 |
| **L1** | 智能减载 | →L2: `P99 ≥ 18.0ms / 1.2s` | →L0: `<11.0ms / 3.0s` | `0.65` | ❌ | ✅ | `5` | `24` | 无（面板标记） |
| **L2** | 稳帧护航 | →L3: `P99 ≥ 23.0ms / 1.5s` | →L1: `<14.0ms / 3.0s` | `0.40` | ❌ | ❌ | `4` | `18` | `⚡ 妖潮激战 · 已智能优化特效稳帧` (3.5s) |
| **L3** | 极速保帧 | — | →L2: `<18.0ms / 3.0s` | `0.25` | ❌ | ❌ (`eco`) | `3` | `12` | `🛡️ 流畅护航已开启`（常驻胶囊） |

### 3.3 主循环、多模式守卫与最新基线（Round 14–21）

- **四种运行模式（`runMode`）**：主线 6 大秘境 × 5 章 = **30 章**（`stage`，含 v1.0 精简前 10 章校验档 `v1_lite`）、⛏️ 90s 灵脉矿洞（`mine`）、🗼 **100 层通天剑塔**（`tower`）、👹 90s 妖王试炼 / 周常冲榜（`boss_trial` / `weekly_trial`）。
- **核心工程加固清单（全部清零）**：
  1. ✅ `syncInstancedVisuals()` 全量紧致打包 + 16-float 矩阵直写 + 空闲跳过 GPU 上传；
  2. ✅ `Projectile.hitIds` 切换 12 槽 `Int16Array`；`pop.cachedWidth` 与 `projectedPopPool` 消除 HUD GC；8 大高频特效走单 DC 实例化池（`instancedPools.ts` + `vfx.ts`）；
  3. ✅ 因果 2.0 `CausalScheduler` 开放 `2–4` 跳能量衰减连锁，修复双重衰减并接入丹田周天 `decayGamma`；
  4. ✅ Boss / 灵塔 / `RoomEnvironment` / `envRT` / `gradePass` 全链路 `disposeVfxObject()` 显存回收，WebGL2 异步贴图升级前强制 `tex.dispose()` 杜绝 `texStorage2D` 尺寸冲突；
  5. ✅ 路线 A 站桩镇山彻底清理 `heroVx / heroVz / heroFacingX / joystick` 冗余状态，双端交互与单血条完全对齐。

---

## 四、 零 GC 空间哈希与事件总线

### `MinionSpatialGrid`（`src/xianxia/core/spatialGrid.ts`, 122 L）
- 覆盖 `x ∈ [-24, 34], z ∈ [-16, 16]`，`cellSize = 3.5`（`17 × 10 = 170` 桶），底层仅 2 个 `Int16Array`（`cellHead[170]`、`nextIdx[600]`），**0 运行期堆分配**。
- 接口：`clear()`、`insert(idx, x, z)`、`queryRadius(x, z, r, cb)`、`queryRect(minX, maxX, minZ, maxZ, cb)`（回调返回 `true` 即提前中止）。
- **约束**：查询期间严禁修改网格结构。

### `GameEventBus`（`src/xianxia/core/eventBus.ts`, 55 L）
- 9 个强类型事件：`enemy:killed`、`reaction:triggered`、`causal:triggered`、`boss:spawned`、`boss:shield_broken`、`boss:killed`、`spell:cast`、`tower:deployed`、`realm:breakthrough`。
- 每个监听回调独立 `try/catch` 隔离，单订阅异常绝不拖垮 60FPS 主循环。

---

## 五、 零 GC 智能托管走位（`src/xianxia/core/autoPilot.ts`, 396 L）与爽感遥测 SDK（`feelTelemetry.ts`, 847 L）

- **智能托管 `autoPilot`**：纯 TS，0 依赖，复用内部 `AutoMoveOutput` 输出对象；5 级决策优先级（手动瞬时让权 → Boss 红圈安全冗余 `2.25` 闪避 → 奇遇拾取 → 拉扯脱困 → 边界柔推）。
- **爽点诊断 SDK `feelTelemetry`（Round 12–13）**：挂载 `globalThis.__XIANXIA_FEEL__`（20 局持久化历史 `wanfa_feel_history_v1`），以 0-GC 30 格 `Uint16Array`（`30 × 0.1s = 3.0s` 滑动窗）采集 **4 大维度 18 项心流指标**（触达节奏 5 / 割草峰值 5 / 好奇探索 4 / 成瘾闭环 4），综合评分档位 `≥88 甲上 / 75–87 甲等 / 60–74 乙等 / <60 待调`；同时作为全项目**唯一 `stage_end` BI 上报源**（Round 13 去重，含 `avgFps / maxCausalCombo / stageIdOverride` 与 `resumeEndless()`）。
