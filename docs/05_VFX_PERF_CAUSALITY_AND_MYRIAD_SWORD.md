# 《万法归宗》特效性能提升、因果引擎 2.0 与「万剑归宗」追踪剑流派技术策划案

> **文档编号**：`DOC-05` · **归属轨道**：会话 B（技能晋升、因果引擎、创意流派与渲染性能优化专项）  
> **配套文档**：与 [`01_VERSION_ROADMAP.md`](./01_VERSION_ROADMAP.md) 及 [`04_SKILL_EVOLUTION_AND_CAUSALITY.md`](./04_SKILL_EVOLUTION_AND_CAUSALITY.md) 互补并行，独立成册以避免多会话并发编辑冲突。  
> **实机代码审计基线**：基于当前工作区实测源码（`engine.ts` 5,998L、`vfx.ts` 4,538L、`shaders.ts` 852L、`spells.ts` 418L、`fusions.ts` 243L、`elementalField.ts` 670L）。

---

## 目录

1. [技能特效性能提升方案（6 大代码级优化）](#一技能特效性能提升方案6-大代码级优化)
2. [运行时「性能提示」与自动降级护航阀（VfxBudgetDirector）](#二运行时性能提示与自动降级护航阀vfxbudgetdirector)
3. [多跳因果机制 2.0 工程落地方案（零卡顿 × 高扩展）](#三多跳因果机制-20-工程落地方案零卡顿--高扩展)
4. [新增剑道流派：「万剑归宗 · 凌霄追踪剑阵 (`sword_myriad`)」完整规格](#四新增剑道流派万剑归宗--凌霄追踪剑阵-sword_myriad完整规格)
5. [实施顺序、改动边界与验收门禁](#五实施顺序改动边界与验收门禁)
6. [借鉴原神战斗体系的 6 大轻量化优化策略与避坑红线](#六借鉴原神战斗体系的-6-大轻量化优化策略与避坑红线)

---

## 一、技能特效性能提升方案（6 大代码级优化）

在已完成静态庭院合批、288 格单 DC 地面场域、`DynamicBeamPool` 与 `InstancedShockwavePool` 的基础上，逐行审计当前源码仍可再榨出 **40%–65% GPU/CPU 性能余量**，重点服务微信/抖音中低端安卓真机与后期密集混战（Wave 4+ / 无尽模式）：

### 1.1 消灭最后 3 个“伪池化”多 DrawCall 爆发特效（66 DC → 3 DC）

| 模块 | 当前实现痛点（源码锚点） | 改造方案 | 实测预期收益 |
| :--- | :--- | :--- | :--- |
| **`SlashArcSystem`** | [`vfx.ts` L987–L1020](../src/xianxia/render/vfx.ts)：28 个独立 `THREE.Mesh` + 28 份独立 `MeshBasicMaterial` | 参照 `InstancedShockwavePool` 改为单 `InstancedMesh(28)` + `InstancedBufferAttribute(aColor, aAlpha)` | 峰值 DrawCalls `-27` |
| **`FlipbookExplosionSystem`** | [`vfx.ts` L2598–L2626](../src/xianxia/render/vfx.ts)：26 个独立 `Mesh` + 26 份 `ShaderMaterial`（每帧 26 次 uniform 切换） | 改为单 `InstancedMesh(26)` + `InstancedBufferAttribute(aFrame, aColor, aAlpha)` + GPU 侧 Billboard 旋转 | 峰值 DrawCalls `-25`，大幅减少 WebGL Program/Uniform 状态切换 |
| **`CastSealSystem`** | [`vfx.ts` L3351–L3376](../src/xianxia/render/vfx.ts)：12 个独立 `Mesh` + 12 份 `MeshBasicMaterial` | 改为单 `InstancedMesh(12)` + `aColor / aAlpha` 属性（同时供新流派「凌霄悬剑光环」复用） | 峰值 DrawCalls `-11` |

> **合计**：混战期高频爆发透明特效从 **66 DrawCalls → 3 DrawCalls（-95.5%）**。

### 1.2 彻底消灭运行期 `new Geometry / new ShaderMaterial / dispose`（根治 P99 帧率尖峰）

微信/抖音移动端 WebGL 驱动对运行期高频创建/销毁 `BufferGeometry` 与 `ShaderMaterial` 极为敏感，当前源码仍有两类高频运行期动态分配：

1. **冲刺残影（[`engine.ts` `spawnDashGhost()` L5551–L5566](../src/xianxia/engine.ts)）**：
   - 现状：每次 `Space` 闪避都循环 `new THREE.ConeGeometry(0.42, 1.35, 5)` + `new THREE.MeshBasicMaterial()`，到期再 `disposeVfxObject`。
   - 改法：收口为 1 个 **16 实例 `DashGhostInstancedPool`**（1 DrawCall，0 运行期 `new/dispose`）。
2. **高频持续/爆发 3D 区域特效（[`engine.ts` `areaEffects` L4760–L5116](../src/xianxia/engine.ts)）**：
   - 现状：`ice_meteor` 分支每 `0.36s` 动态新建并销毁 1 个 `glacial_eruption`；双火龙卷、破空巨剑、冰龙 + `DragonRibbonTrail`、陨石、地面裂纹均在施法时 `buildXxxMesh()`、到期 `disposeVfxObject()`。
   - 改法：
     - 建立开机预热 **Prefab 对象池（`AreaVfxPool`）**：`glacial_eruption ×6`、`grand_sword ×4`、`flame_vortex ×4`、`ice_dragon ×4`、`impact_decal ×8`，回收时仅置 `visible = false` 并重置 uniform，**战斗期间 0 次 `new` / 0 次 `dispose`**；
     - 将 `DragonRibbonTrail`（独立 `BufferGeometry + ShaderMaterial`）并入统一的 **`SwordRibbonSystem`**（提升容量至 160 条、支持可配宽度/节点数），冰龙拖尾 0 新增 DrawCall。

### 1.3 Fragment Shader 片元减负（攻克低端安卓机像素填充率瓶颈）

审计 [`shaders.ts`](../src/xianxia/render/shaders.ts) 定位到 3 处高耗片元热点：

1. **火龙卷 32 次哈希噪声（`createFlameVortexShaderMaterial` L59–L77）**：
   - 现状：单像素执行 `2 × 4-octave fbm()` = 8 次 `vnoise()` = **32 次 `hash21()`**，且内外双漏斗 `DoubleSide` 叠乘 `UnrealBloomPass`。
   - 改法：启动时用离线 Canvas 生成一张 **128×128 无缝 Tileable 噪声纹理**（`R=低频流焰, G=高频火星, B=扭曲偏移`，**0 KB 包体增量、64 KB 显存**），片元改为 **2 次 `texture2D` 查表**，GPU 片元开销直降 **75%+**。
2. **288 格地面场域空分支计算（`createElementalFieldGroundShaderMaterial` L715–L788）**：
   - 现状：即便场上只有冰域，片元仍无条件计算火/雷/毒所有 `vnoise()` 与 `pow(..., 10.0)`。
   - 改法：为每层元素加早退门控（`if (fire > 0.04) { ... }`、`if (thunder > 0.04) { ... }`），并复用上述 128×128 预烘焙噪声贴图替代 `vnoise()`。
3. **600 小怪冰笼几何与着色器过重（`createFresnelShieldShaderMaterial` L163–L191 + `minionIceMesh`）**：
   - 现状：每个冰冻小怪用 `OctahedronGeometry(0.86, 1)`（80 面）+ `DoubleSide` + `atan()` + 六边形 SDF。100 只怪同屏冻结时片元压力极大。
   - 改法：Boss 护盾保留完整六边形 SDF；小怪冰笼改为 **`OctahedronGeometry(0.86, 0)`（8 面，顶点数 -90%）+ `THREE.FrontSide` + 极简 Fresnel 着色器（去掉 `atan` 与六边形 SDF）**。

### 1.4 `syncInstancedVisuals()` 紧致写入 + 动态 `mesh.count`（砍 40%–60% CPU 矩阵同步）

- 现状（[`engine.ts` L5590–L5740](../src/xianxia/engine.ts)）：每帧盲循环全部 `600 怪 + 520 碎片 + 420 经验晶 + 340 飞剑 = 1,880` 槽位，死亡槽也反复调 `dummy.updateMatrix()` + `setMatrixAt()`，且 GPU 顶点着色器每帧空跑全部满额实例。
- 改法：
  1. **紧致写入（Compact Packing）**：只将存活实例紧密写入索引 `0 .. activeCount - 1`，末尾直接设置 `mesh.count = activeCount`（`projMesh.count`、`minionIceMesh.count`、`debrisMesh.count`、`xpMesh.count`、`minionShadowMesh.count`、`minionSpriteMesh.count`）；
  2. **手写 16-float 矩阵直填**：直接向 `mesh.instanceMatrix.array[off..off+15]` 写入平移/缩放/Y 轴旋转矩阵，跳过 `THREE.Object3D` 的欧拉角→四元数→矩阵分解，单帧可省去上千次三角/对象开销。

### 1.5 2D 飘字 HUD Canvas 去除每帧 `measureText` 与临时数组 GC

- 现状（[`engine.ts` `renderHudOverlay()` L5776–L5862](../src/xianxia/engine.ts)）：每帧新建 `normalItems / pillItems` 数组、逐条重设 `ctx.font` 并调用极耗 CPU 的 `ctx.measureText(pop.text)`。
- 改法：
  1. 在 `addPop()` 写入或合层更新文本时**缓存 `pop.cachedWidth`**（只测 1 次，渲染 60 帧零重测）；
  2. 复用预分配 `normalItems / pillItems` 数组（`length = 0`）；
  3. 按 `fontSize` 分桶绘制，将每帧 `ctx.font` 切换从 30+ 次降到最多 3 次。

### 1.6 空闲动态缓冲跳过上传 + 子飞剑丝带分级裁剪

- `GlowBurstSystem`（1500 粒子）与 `SwordRibbonSystem` 活跃数为 0 时，跳过 `needsUpdate = true` 与顶点更新；
- 维护活跃段尾部高水位，配合 `geometry.setDrawRange(0, activeVerts)` 避免 GPU 空画退化三角形；
- 中/低画质及高压水位下，对 `isChild` 分裂小飞剑自动关闭丝带，仅保留主飞剑、追踪仙剑与破空巨剑丝带。

---

## 二、运行时「性能提示」与自动降级护航阀（`VfxBudgetDirector`）

基于 `engine.ts` 已有的 60 帧滑动窗口 `p99FrameMs`，新增轻量 `src/xianxia/core/vfxBudgetDirector.ts`，实现 **“高配炫到爆、低配永不卡、降级有透明提示”**：

### 2.1 四级压力水位与滞回防抖规则

| 压力水位 | 触发条件（降档） | 恢复条件（升档防抖） | 自动特效与渲染调节动作 | 玩家端性能提示（UX） |
| :--- | :--- | :--- | :--- | :--- |
| **L0 充裕** | — | `P99 < 12ms` 连续 4s | 100% 粒子、全丝带、半分辨 Bloom、飘字上限 32 | 无提示（`📊` 面板绿灯） |
| **L1 轻压** | `P99 ≥ 14ms` 连续 1.2s | `P99 < 11.5ms` 连续 4s | 粒子发射量 `×0.65`；关闭 `isChild` 子飞剑丝带；非暴击火花采样减半 | 无打扰（`📊` 面板标记 `智能减载 L1`） |
| **L2 高压** | `P99 ≥ 18ms` 连续 1.2s | `P99 < 14ms` 连续 5s | 临时关闭 `UnrealBloomPass`（改由 Additive 贴图保光感）；单帧因果爆破上限 `6 → 4`；飘字上限 18 | 顶部轻提示 3s：`⚡ 妖潮激战 · 已智能优化特效稳帧` |
| **L3 紧急保命** | `P99 ≥ 23ms` 连续 1.5s | 需玩家手动点击或下波恢复 | DPR 强制锁 `1.0`、切换 `eco` 直出、关实时阴影、飘字上限 12 | 右上角非侵入胶囊：`🛡️ 流畅护航已开启 [切换画质]` |

### 2.2 暴露给各系统的统一只读预算接口

```ts
export interface VfxBudgetSnapshot {
  tier: 0 | 1 | 2 | 3;
  particleScale: number;        // 1.0 | 0.65 | 0.4 | 0.25
  allowChildRibbons: boolean;
  allowBloom: boolean;
  maxCausalPerFrame: number;    // 6 | 5 | 4 | 3
  maxFloatingPops: number;      // 32 | 24 | 18 | 12
  noticeText: string | null;    // Non-blocking HUD hint
}
```

---

## 三、多跳因果机制 2.0 工程落地方案（零卡顿 × 高扩展）

在保留当前 Round 7/9 288 格零 GC 灵脉场底座上，通过以下 **5 项架构升级** 解决「一跳即止、硬编码 `if/else` 分散、密集混战递归风险、金/土/虚场域缺席」四大瓶颈：

### 3.1 统一零 GC 因果调度环队列（`CausalScheduler`，彻底展平递归）

- **现状风险**：[`engine.ts` L4593–L4618](../src/xianxia/engine.ts) 在飞剑 `minionGrid.queryRadius` 命中回调内直接嵌套了第二次 `minionGrid.queryRadius`（玄冰碎冰溅射）；`damageMinion()` 内部又同步触发 `strikeSkyLightning()` 再次重入 `damageMinion()`。当引入多跳因果与新流派高频命中时，存在网格查询重入与调用栈雪崩风险。
- **工程解法**：新建 `src/xianxia/core/causalScheduler.ts`（预分配 64 槽环形缓冲，**0 运行期对象分配**）：
  - 所有碰撞、击杀、闪避、灵塔攻击回调 **仅 O(1) 写入事件槽**，严禁同步递归开 AOE；
  - 主循环末尾按 3 级优先级统一分帧出队结算：
    1. **Phase 1 — 五行相生演化**（每帧上限 4）：先扩容/转化场域，为后续引爆造“燃料”；
    2. **Phase 2 — 五行相克/超导引爆**（每帧上限 `budget.maxCausalPerFrame`）：高能区域爆破 + 施加易伤/破甲；
    3. **Phase 3 — 派生收尾**（每帧上限 5）：连环尸爆、碎冰溅射、天雷补刀、剑意追踪折返；
  - 溢出事件自动顺延至下一帧（16ms 后）接力爆开——既平抑 P99 尖峰，又在听觉与视觉上形成更具爽感的 **“滋—啪—轰—轰！”多米诺节奏波**。

### 3.2 「288 格同格空间聚变合并」（Spatial Bucket Coalescing）

- **痛点**：12 把追踪飞剑同一帧穿过火域并同时砸中同一片冰冻妖群，若逐剑结算会迅速打爆单帧上限且特效重叠糊屏。
- **解法**：`CausalScheduler` 内部维护 `cellBucketStamp[288]`（`Uint16Array`）与 `cellBucketSlot[288]`（`Int16Array`）。同一帧内落在同一格的同类因果反应 **自动合并为 1 次「聚变反应」**：
  - 聚变伤害公式（软递增，防止数值爆炸秒杀 Boss）：
    $$D_{\text{coalesced}} = D_{\text{base}} \times \bigl(1 + 0.35 \cdot \ln(1 + N_{\text{hits}})\bigr)$$
  - 聚变半径增加 `min(2.2, 0.35 * (N - 1))`，只生成 **1 个高冲击力大环 + 1 条合并飘字**（如 `💥 雷火聚变 ×8 · 2980!`），CPU 降 5–10 倍，视觉清爽度翻倍。

### 3.3 多跳能量衰减守恒 + 同源防震荡位掩码

解除 `flushDeferredCausalQueue` 中 `allowReaction = false` 的一跳锁死，开放 **2–4 跳真连锁**（如 `追踪剑过火海 → 木生火扩域 → 雷火天劫 → 暴击引天雷 → 冰面导电`），同时用三道硬护栏锁死稳定性：

1. **能量衰减公式**：
   $$E_{h+1} = E_h \times \gamma \quad (\gamma = 0.68,\; h_{\max} = 4,\; E_{\min} = 0.25)$$
   当 $h \ge h_{\max}$ 或 $E_{h+1} < E_{\min}$ 时，因果链终止并结算终结回响；后续每跳的伤害与波及半径按 $E_h$ 线性缩放。
2. **规则去重位掩码（`visitedRuleMask: uint32`）**：每条因果链携带 32-bit 掩码，同一条链中**绝不重复触发同一条因果规则**，从数学上杜绝 `A → B → A` 死循环。
3. **格冷却门控**：沿用 `elementalField.ts` 单格 `0.5s` `reactCd`。

### 3.4 288 格七行灵脉场 2.0（双 1.15 KB DataTexture，地面仍严格 1 DC）

在 [`elementalField.ts`](../src/xianxia/core/elementalField.ts) 中新增第二张同样仅 `1.15 KB` 的 `24×12 RGBA DataTexture`（`FieldTexB`），与原 `FieldTexA` 共同绑定到同一个 `fieldGroundMat`：

- **`FieldTexA`（1.15 KB）**：`R = fire`、`G = ice`、`B = thunder`、`A = poison (wood)`
- **`FieldTexB`（1.15 KB）**：`R = metal（剑气锐地/金痕）`、`G = earth（熔岩晶岩/流沙）`、`B = void（虚空裂隙）`、`A = flash（独立引爆高光与相生脉冲）`

即可在 **地面 DrawCall = 1 不变** 的前提下，完整落地 `DOC-04` 规划的 **五行相生 5 条链（水生木→木生火→火生土→土生金→金生水）** 与 **4 种二阶反应（雷金磁暴 / 冻土裂变 / 归墟冰涡 / 虚空寂雷）**。

### 3.5 热路径微观去 GC 配套

- 将 `engine.ts` 高频循环中的 `Math.hypot(dx, dz) <= r` 统一替换为 `dx * dx + dz * dz <= r * r`；
- 将 `Projectile.hitSet`（JS `Set<number>`）替换为轻量固定环槽 `hitIds: Int16Array(12)` + `hitCount`（单发飞剑常规穿透 ≤ 12，极速线性扫描比 JS `Set` 哈希更快且 **0 GC 压力**）。

---

## 四、新增剑道流派：「万剑归宗 · 凌霄追踪剑阵 (`sword_myriad`)」完整规格

### 4.1 剑道三流派定位矩阵（三足鼎立，无体验重叠）

当前 [`spells.ts`](../src/xianxia/content/spells.ts) 中 `青云剑诀 (sword)` 在 Lv.3 仅有 2 条路线（`破空巨剑` vs `旋风剑轮`）。新增 **路线 C「万剑归宗 · 凌霄御剑 (`sword_myriad`)」**，形成经典仙侠剑修三大终极流派：

| 路线 | Branch ID | 流派名 | 核心弹道与战斗手感 | 强化收益（Pros） | 路线代价（Cons） | Lv.5 圆满法相 |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **A** | `sword_giant` | **破空巨剑** | 直线巨剑贯场 | 正中斩出 6 米金色巨剑，超高单体破盾与全图贯穿 | 齐发飞剑数 -2，冷却 +18% | **天剑斩仙**（每 3 轮镇地天剑震荡） |
| **B** | `sword_tempest` | **旋风剑轮** | 回旋镖二段切割 + 分裂 | 高速回旋往返切割，命中分裂子刃高频穿火/穿冰 | 单剑基础伤 -18%，偏依赖往返站位 | **天罗剑狱** *(原名万剑归宗让位给路线 C)*：360° 环形剑幕共振 |
| **C (新)** | **`sword_myriad`** | **万剑归宗** | **悬剑光环蓄势 → 弧线强追踪 → 穿敌折返连追 (`seek_chain`)** | 背后凌霄剑阵齐发 **6–12 柄强追踪仙剑**；智能分摊锁敌永不空剑，穿敌后**自动急转弯二次索敌连追**，死锁高机动妖潮与 Boss！ | 单剑击退力 -40%，不附带巨剑霸体震击；每柄连追需耗尽寿命/穿透后才消散 | **万剑归宗 · 诛仙剑海**：每第 3 轮背后升起 **18 柄半圆金青巨剑光环**蓄势齐射，追踪穿火/穿冰额外化出 1 道追踪剑影分身！ |

> **命名理顺说明**：为避免与现行 [`spells.ts` L256–L261](../src/xianxia/content/spells.ts) 中 `sword_tempest` 的 Lv.5 圆满名重名，建议实施时将 `sword_tempest` 的 Lv.5 圆满更名为 **「天罗剑狱」**，把最具号召力的仙侠核心名号 **「万剑归宗」** 正式赋予本追踪剑流派。

---

### 4.2 「可追踪的剑」核心运动学与智能索敌算法（`trajectory: 'seek_chain'`）

为呈现国风仙侠“**浮空成阵 → 散花扬弧 → 折返穿杀 → 游剑绕斩大妖**”的极致爽感，新弹道 `seek_chain` 在现有 `Projectile` 结构体上仅增加 **5 个零 GC 标量字段**，分三阶段运行：

```ts
// 仅在 Projectile 预分配结构中追加（0 GC，不新建对象）
hoverTimer: number;       // >0 处于背后剑阵悬停蓄势期
hoverAngle: number;       // 在主角背后半圆剑环上的角度偏移 (-80° ~ +80°)
hoverRadius: number;      // 剑环半径 (2.2 ~ 3.2)
targetIdx: number;        // 当前锁定目标：-1 无目标，-99 Boss，0..599 小怪槽位索引
reseekCount: number;      // 本剑已完成的「穿敌折返索敌」次数（用于增伤与特效触发）
```

#### 三阶段弹道状态机

```mermaid
flowchart LR
    S1["阶段 1: 凌霄悬剑蓄势 (0.12s ~ 0.30s 错峰)"] -->|"剑尖实时指向锁定目标, 随波浪逐柄破空"| S2["阶段 2: 离阵扬弧 (0.12s)"]
    S2 -->|"沿剑环外法线优雅扬起贝塞尔弧线初速"| S3["阶段 3: 强追踪连追 seek_chain"]
    S3 -->|"穿刺命中当前目标 或 目标阵亡"| S4{"仍有穿透次数?"}
    S4 -->|"是: 14m 内 O(1) 索敌下一未命中目标"| S5["拐点急转 11.5 rad/s + 迸发十字星芒 + 伤害/速度 +12%"]
    S5 --> S3
    S4 -->|"场上仅剩 Boss"| S6["3.2m 外优雅环绕回旋弧线 -> 再次回刺 Boss (游剑绕斩)"]
    S6 --> S3
    S4 -->|"穿透耗尽或寿命归零"| S7["分离拖尾丝带回收槽位"]
```

1. **阶段 1 · 凌霄悬剑蓄势（Staggered Hover Array）**：
   - 施法瞬间，6–12 柄（Lv5 爆发轮为 18 柄）仙剑在主角背后高空（`y = 1.6 ~ 3.2`）排成 **160° 半圆莲华弧阵**，微微浮游跟随主角，剑尖实时朝向已分配的目标；
   - 每柄剑设置错峰延迟 `hoverTimer = 0.10 + i * 0.022`（从剑环两侧向中心或由左向右如波浪依次射出，配合限流清脆剑鸣，打击节奏极强！）。
2. **阶段 2 · 智能分摊锁敌（Anti-Overkill Multi-Target Assignment）**：
   - 施法时通过 `minionGrid` 收集 32m 内存活敌怪，按威胁度排序（`Boss > 精英 > 靠近护山阵小怪`）；
   - **避免 12 把剑全扎死同一只残血小妖**：按轮询分摊 `targetIdx`（Boss/精英最多同时分配 3–4 柄，其余自动散开覆盖全屏杂兵），保证**每一柄剑都有明确去向、零空挥浪费**。
3. **阶段 3 · 高机动强追踪 & 折返连追（Re-Seek Chain）**：
   - 转向角速度提升至 **`11.5 rad/s`**（普通 `homing` 仅 `6.5 rad/s`），最高速度随每次成功折返加速 `+10%`（上限 `42 u/s`）；
   - 穿透目标或目标被其他技能击杀后，**立即在 14m 半径内重选下一名未在 `hitIds` 中的敌人**，触发 `reseekCount += 1`；
   - **单体 Boss 特化「游剑绕斩」**：当场上只剩 Boss 时，穿刺 Boss 后先沿切线飞出 `3.2m` 再清空 Boss 命中标记优雅折返再次刺穿（单剑对 Boss 最多循环折返 3 次），视觉上呈现教科书级的“漫天飞剑绕大妖来回穿杀”！

---

### 4.3 「万剑归宗」专属 3D 特效规格（震撼奇观 × 0 新增 DrawCall）

严格遵守本文第一部分的性能红线，全部视觉层级 **100% 复用现有或即将实例化的单 DC 渲染池**：

| 视觉层 | 美术与动态表现 | 底层池复用方案 | 新增 DrawCall |
| :--- | :--- | :--- | :---: |
| **1. 背后凌霄剑阵光环** | 施法瞬间在主角背后 `y = 2.1` 处竖立展开一枚直径 `4.8m` 的**青金色八芒八卦剑环**，持续 0.45s 缓慢旋转消散 | 复用 `CastSealSystem`（增加可选 `verticalPitch` 竖立模式，与脚底法印同属 1 个 `InstancedMesh`） | **0** |
| **2. 悬空列阵发光仙剑** | 6–18 柄仙剑按莲华弧悬浮在光环外沿，蓄势结束离弦瞬间剑体脉冲放大 `1.22×` 并绽出白金剑芒 | 复用 `projMesh` (`InstancedMesh`)，在 `hoverTimer > 0` 期间做 Y 轴抬升与微幅高频剑颤 | **0** |
| **3. 高流光曲率追踪丝带** | 追踪飞剑拖拽更宽更丝滑的 **内白芯 + 外青金羽化拖尾**；急转弯时自动缩短采样步长（`0.012s`）保证弯道圆润无折角；过火域/冰域实时变橙红/冰蓝 | 复用 `SwordRibbonSystem`（1 DC 池，高水位支持 160 条） | **0** |
| **4. 锁敌金丝预瞄 & 剑印** | Boss 或被 ≥2 柄仙剑同时锁定的精英身上，蓄势离弦前闪过 0.16s 极细青金锁定引导丝线 + 脚下旋转剑印 | 预瞄细丝复用 `DynamicBeamPool`（1 DC）；目标剑印复用 `InstancedShockwavePool` 反向收缩环（1 DC） | **0** |
| **5. 穿敌折返星芒闪爆** | 每次 `reseekCount +1`（穿敌急转拐点），在折返点绽放 1 道青金十字剑芒 + 4 颗方向火星，强化追踪连杀的视觉反馈 | 复用 `SlashArcSystem`（升级 InstancedMesh 后 1 DC）+ `GlowBurstSystem`（1 DC） | **0** |
| **6. Lv.5「诛仙剑海」盛景** | 每第 3 轮额外触发一次轻镜头微震 + 18 柄双层错落剑环（内环金色、外环冰青色）齐射，全屏剑河奔流 | 纯参数缩放 + 现有池复用 | **0** |

---

### 4.4 因果联动、升级卡与 UI 适配规格

#### 1. 与现有因果体系的深度联动
- **过场域自动淬刃（天然强适配）**：由于追踪剑采用宽幅曲线飞行并在战场高频折返，比直线飞剑更容易多次穿过 **八卦火域（剑过火海）** 与 **沧溟冰龙冰霜道（玄冰剑气）**，且可在一次飞行中“先穿冰淬刃 → 再穿火蒸爆”！
- **Lv.4 因果铸印「剑意回流」特化协同**：追踪剑每次完成穿敌折返连追（`reseekCount >= 1`），本剑伤害额外 `+12%`（最高 3 层 `+36%`）并同步触发 `sword_cd_refund` 冷却返还。
- **兼容全部 4 大现有合道超武 + 预留第 5 套专属合道**：
  - 兼容 `焚天诛仙剑阵`、`太阴碎星剑河`、`万碑御剑天罗`（灵塔齐射镜像剑气自动继承 `seek_chain` 强追踪！）；
  - **新增预留第 5 合道超武「⚡⚔️ 九霄御剑天雷阵 (`fusion_myriad_thunder`)」**：`青云剑诀三阶（万剑归宗）+ 九霄雷链三阶 + 触发 5 次雷系因果` → 追踪飞剑每次折返索敌时，在旧目标与新目标之间拉出一道导电紫霄雷弧，空中织成 3D 剑雷天网！
- **新增 1 张流派专属肉鸽卡（后续合入 `upgrades.ts`）**：
  - **`sword_myriad_echo`「万剑归心 · 折返增殖」**（mythic，前提 `branch === 'sword_myriad'`）：追踪飞剑穿透目标达到第 2 次折返时，原地分裂 1 柄同元素追踪剑影并延长追踪寿命 `+0.5s`。

#### 2. 代码接入点清单（零侵入式最小改动）
待当前并行会话（会话 A）稳定后，落地 `sword_myriad` 仅涉及以下 6 处清晰接口：
1. **`src/xianxia/core/types.ts`**：
   - `TrajectoryBehavior` 追加 `'seek_chain'`；
   - `SkillBranchId` 追加 `'sword_myriad'`；
   - `SkillBranchSpec['side']` 扩展为 `'A' | 'B' | 'C'`；
   - `EngineEvents['onBranchEvolution']` 放宽为 `(slotKey: CoreSlotKey, branches: SkillBranchSpec[]) => void`。
2. **`src/xianxia/content/spells.ts`**：
   - `SKILL_BRANCHES` 类型由 `[SkillBranchSpec, SkillBranchSpec]` 放宽为 `SkillBranchSpec[]`，在 `sword` 中追加路线 C `sword_myriad`；
   - `BRANCH_LV5_CAPSTONES` 将 `sword_tempest` 改名为 `天罗剑狱`，新增 `sword_myriad` 的 Lv.5 圆满 `万剑归宗 · 诛仙剑海`；
   - `BRANCH_LOOKUP` 遍历 `for (const list of Object.values(SKILL_BRANCHES)) for (const b of list)` 自动兼容 2 或 3 分支。
3. **`src/xianxia/core/spellRegistry.ts`**：
   - `sword_fan` 执行器识别 `branch === 'sword_myriad'`：计算 6–12（Lv5 每第 3 轮 18）柄悬剑槽位、分配弧形 `hoverAngle / hoverTimer`，触发竖立凌霄剑阵光环。
4. **`src/xianxia/engine.ts`**：
   - `Projectile` 增加 5 个零 GC 标量字段，在 `updateSimulation` 投射物循环中实现 `seek_chain` 三阶段运动与智能分摊索敌 / Boss 游剑绕斩；
   - `castSlot` 记录剑槽施法轮次以驱动 Lv.5 每 3 轮「诛仙剑海」盛景。
5. **`src/xianxia/render/vfx.ts`**：
   - `CastSealSystem.spawnSeal()` 增加可选 `vertical?: boolean` 与 `yaw?: number` 参数以绘制主角背后竖立凌霄剑阵光环；
   - `SwordRibbonSystem.updateRibbonHead()` 支持 `tightSample?: boolean` 让急转弯追踪丝带丝滑无折角。
6. **`src/xianxia/ui.ts` & `src/style.css`**：
   - `openBranchEvolutionModal()` 标题按 `branches.length` 动态显示「互斥进化二选一 / 三选一」，`.branch-grid` 加 `.cols-3` 响应式三列样式（横屏 3 卡并排、竖屏自动紧凑适配）。

---

## 五、实施顺序、改动边界与验收门禁

为确保与 [`01_VERSION_ROADMAP.md`](./01_VERSION_ROADMAP.md) 进度步调一致、互不踩踏，推荐按 **3 个短平快迭代包** 依次交付：

| 迭代包 | 归属里程碑 | 核心交付 | 独立验收门禁 |
| :--- | :--- | :--- | :--- |
| **Pack A · 「万剑归宗」追踪剑流派** | M1 增量（1–2 天） | `sword_myriad` 第 3 分支 + `seek_chain` 三阶段追踪与 Boss 游剑绕斩 + 背后悬剑光环/高流光丝带/预瞄金丝 + UI 3 选 1 适配 | 1. 选「万剑归宗」后实机清晰可见背后剑环悬停→波浪齐射→穿敌折返连追→绕斩 Boss；<br>2. 新增 DrawCall `= 0`；<br>3. `npm run build` & `build:minigame` 0 报错 |
| **Pack B · 特效性能大提速 + 自适应提示** | M1 封板前（2–3 天） | `SlashArc / Flipbook / CastSeal / DashGhost` 全转单 DC `InstancedMesh` + `syncInstancedVisuals` 紧致 `mesh.count` + 火龙卷噪声贴图 + 小怪冰笼 8 面简模 + `VfxBudgetDirector` 4 档自适应降级提示 | 1. 重度 200 怪 + 双龙 + 万剑归宗混战下 DrawCalls `< 110`；<br>2. P99 帧耗较基线再降 `≥ 30%`；<br>3. 触发高压测试时右上角平滑出现流畅护航提示，无闪屏 |
| **Pack C · 多跳因果引擎 2.0 底座** | M2 / v1.1（3–5 天） | `causalScheduler.ts` 零 GC 环队列 + 288 格同格聚变合并 + `hop/energy/visitedRuleMask` 守恒 + 双 `1.15 KB` DataTexture 七行灵脉场 2.0 + 五行相生 5 链 & 二阶反应 + **两档 ICD / 强弱灵气量 / 增幅剧变灵丹三轨公式 / 元素量破 Boss 盾 / 反应产灵珠充能** | 1. 实机触发 ≥3 跳真连锁因果（如剑过火海→木生火→雷火天劫→冰面导电）且不掉帧（P99 `< 16.0ms`）；<br>2. 地面场域仍严格保持 `1 DrawCall`；<br>3. `dist-minigame` 首包 `< 1.60 MB`；<br>4. 高频剑雨不再洗空巨剑/天雷反应底子，且后期高练度下 Boss 护盾战仍稳定维持 `10–18s` 博弈感 |

---

## 六、借鉴原神战斗体系的 6 大轻量化优化策略与避坑红线

> **借鉴原则**：取原神元素反应与技能循环的 **底层数学骨架与分工逻辑**，去其重度 ARPG 手动排轴与隐性百科门槛；所有机制必须服从《万法归宗》**600 怪同屏 60 FPS + 小游戏 3 秒看懂** 的核心约束。

### 6.1 两档 ICD（内置附着冷却）分工：保护大招收益、消除高频洗底

- **解决痛点**：引入 `万剑归宗 (sword_myriad)` 与 `旋风剑轮 (sword_tempest)` 这类高频多段飞剑后，若每一发小飞剑都无差别触发并消耗场域/怪物元素底子，会导致真正的重招（`破空巨剑`、`九霄天雷柱`、`五指山陨石`）吃不到高倍反应，同时引发无效反应风暴。
- **落地设计（极简两档，不做复杂角色表）**：

| ICD 档位 | 适用技能 / 弹道 | 附着与反应触发规则 | 玩家可见大白话标签 |
| :--- | :--- | :--- | :--- |
| **`standard_3hit`（三击一挂）** | 常规小飞剑、`旋风剑轮` 分裂子刃、`万剑归宗` 追踪小剑、持续高频 DoT | 同一技能槽对同区域/同目标每累计命中 **3 次** 或间隔 **2.0s** 触发 1 次元素附着与反应 | `[高频挂底]` |
| **`zero_icd`（0-ICD 必触发）** | `破空巨剑`、`九霄天雷柱`、`五指山陨石`、`玄冰陨笋`、`Lv.5 圆满爆发`、`Q 剑仙真身` | 每次命中**无视内置冷却必定触发元素反应**，优先吃满增幅倍率 | `[必触核爆]` |

### 6.2 强/弱灵气量（1.0U / 0.35U）与不对称消耗法则

直接升级 [`elementalField.ts`](../src/xianxia/core/elementalField.ts) 中已有的 `[0..1]` 浮点场域强度与 `retainRatio`：

- **强灵气写入（`1.0U`）**：大型铺场/领域技能（`沧溟冰龙`、`八卦火域`、`太古炎炉`、`寒冰聚灵坛`、`青帝灵藤`）写入满额强灵气；
- **弱灵气写入（`0.35U`）**：飞剑命中残痕、分裂子刃、普攻涂抹仅写入弱灵气；
- **不对称反应消耗**：
  - **常规顺向高频连打**（如 `火剑穿强冰原`、`雷链打强冰原`）：每次仅消耗 **`0.40U`**，使一片强冰原稳定支撑 **2–3 波连续超导或碎冰**，不再“一发剑气就把冰原融干”；
  - **强克制破盾反应**（如 `强水破火 Boss 盾`、`强火破木/金 Boss 盾`）：执行 **`2.0×` 强消耗**，换取高额破盾收益。

### 6.3 三轨反应分工（增幅 × 剧变 × 仙侠版「二阶灵丹实体」）

打破目前 [`reactions.ts`](../src/xianxia/content/reactions.ts) 6 个反应全走 `baseDamage × mult` 单一公式的同质化，让不同流派各得其所：

| 反应赛道 | 涵盖反应 | 核心伤害公式（概念） | 最适配流派 |
| :--- | :--- | :--- | :--- |
| **轨道 1 · 增幅反应** | `碎冰爆击`、`极温蒸爆`、`熔岩震爆` | 乘算触发技能自身的**基础倍率 × 暴击爆伤** | 单段高伤核爆流（`破空巨剑`、`玄冰陨笋`、`五指山陨石`） |
| **轨道 2 · 剧变反应** | `极寒超导`、`雷火天劫`、`业火毒爆`、`雷金磁暴` | **境界固定基伤 × `(1 + 因果连击精通 + 宗门五行天赋)`**，无视部分重甲减伤 + 固定破盾削韧 | 高频低单伤多段流（`万剑归宗`、`旋风剑轮`、`全图超导电`） |
| **轨道 3 · 二阶灵丹实体** *(对标超绽放 / 烈绽放)* | **水生木 → 凝结「青木灵丹」**（场上可见发光丹丸，上限 6 颗） | ① 被 **`⚡雷链 / 引雷塔`** 劈中 → 化作 **3 枚追踪紫雷爆弹**锁敌轰炸（仙侠版超绽放！）；<br>② 被 **`🔥火域 / 炎剑`** 烧到 → 引发 **超大半径业火莲华核爆**（仙侠版烈绽放！） | 全流派通吃，视觉直观 10 倍，极适合 15 秒短视频奇观展示 |

> **渲染零成本提示**：场上最多 6 颗「青木灵丹」可直接复用 `xpMesh` 放大变体或 6 实例 `InstancedMesh`（≤1 DC）；紫雷追踪爆弹直接复用 `projMesh` 的 `seek_chain` 强追踪弹道！

### 6.4 Boss 护盾改吃「克制元素量 + 反应次数」（永久防数值崩坏）

- **痛点**：随着后续 `Lv.6+ 化境`、合道超武、`灵脉道纹` 与局外养成加深，纯血量/纯伤害护盾极易在后期被 1 秒融化，或前期刮痧打不动。
- **改法**：Boss 护盾削减拆分为 **双权重结算**：
  - **70% 权重看「克制元素量（Gauge Units）与元素反应/因果触发次数」**（固定削盾值，不受白值伤害膨胀影响）；
  - **30% 权重看常规伤害转化**（保留玩家堆攻击力的正向反馈）。
- **收益**：彻底锁死 **“懂机制、配克制、打因果 > 无脑堆白值”** 的长期策略深度，让核心 Boss 战从 Wave 2 到无尽 Wave 30 都能稳定维持 **10–18 秒** 的高张力博弈。

### 6.5 反应产球充能（Energy Funneling，0 新增 DC 闭环大招循环）

- 每次触发**高阶因果反应、二阶灵丹引爆或击破 Boss 护盾**时，从爆点额外飞出 2–3 颗亮金色「天道灵珠」自动磁吸飞向主角（**直接复用 `xpMesh` 磁吸粒子，0 新增 DrawCall**）；
- 主角吸收灵珠后，除常规经验外，直接为 **「Q 剑仙真身剑心值」「灵塔部署充能进度」「万剑归宗第 3 轮爆发计数」** 充能，让玩家肉眼可见 **“打反应 → 满屏吸灵珠 → 秒开大招”** 的爽感循环。

### 6.6 确定性染色优先级 + 双同源五行共鸣光环

1. **确定性场域附魔/染色优先级**：飞剑、`万剑归宗` 追踪剑、虚空黑洞同时接触 288 格多种复合元素时，严格按 **`🔥火 > ❄️冰 > ⚡雷 > 🌿毒`** 顺序判定（若同时满足 `冰 + 火` 则优先触发 `极温蒸爆` 而非随机覆盖），保证高手连招 100% 可控。
2. **双同源五行共鸣光环**：当玩家通过「基础技能 + 灵塔 + AI 自创神通/魂核」凑齐 **≥2 个同元素来源** 时，自动激活极简常驻共鸣（在顶部羁绊栏展示）：
   - **双金共鸣**：全法术暴击率 `+18%`，破甲效果提升；
   - **双火共鸣**：全法术攻击力 `+22%`，灼烧持续 `+1.5s`；
   - **双冰共鸣**：对冻结目标暴击伤害 `+30%`，冰域减速加强；
   - **双雷共鸣**：每次触发因果反应额外产出 1 颗充能灵珠并 `-0.12s` 全技能冷却。

### 6.7 轻量类型契约扩展（平滑合入 `types.ts` / `reactions.ts`）

```ts
export type IcdGroup = 'standard_3hit' | 'zero_icd';
export type ReactionTrack = 'amplifying' | 'transformative' | 'seed_entity';

// 追加至 SpellSpec（可选字段，默认向后兼容）
// icdGroup?: IcdGroup;          // 默认：巨剑/天雷/陨石为 'zero_icd'，其余多段为 'standard_3hit'
// gaugeUnits?: number;          // 铺场大招 1.0，高频飞剑 0.35
// roleTag?: string;             // HUD/卡片简短标签，如 '强挂冰' | '必触核爆' | '高频挂底'

// 追加至 ElementalReactionSpec
// track: ReactionTrack;
// fieldConsumeUnits: number;    // 不对称消耗量：顺向连打 0.40，强克制破盾 0.85
// bossShieldGaugeShred: number; // 对 Boss 护盾的固定机制削盾占比（抗数值膨胀）
```

### 6.8 3 条「严禁照搬」的小游戏避坑红线

1. **❌ 严禁给 600 只小怪逐只维护复杂多元素共存附着表**：必须坚持 **「元素量托管在 288 格空间场域（O(1)）+ 小怪仅留极简状态计时器」**，绝不牺牲帧率换微观拟真。
2. **❌ 严禁强迫玩家手动卡 15 秒严格切人排轴**：小游戏以单手走位 + 自动施法为核心，所有“挂底 → 触发”必须靠技能自然 CD 错峰即可自动打出 70% 爽感，走位/闪避/布塔/Q 大招负责把上限拉到 150%。
3. **❌ 严禁把规则藏成黑盒公式**：ICD 档位、强弱挂底、灵丹引爆与共鸣效果必须在升级卡和因果图鉴里用 **2–4 字大白话标签** 直接亮明，确保零攻略也能看懂。
