---
id: kb-04-vfx-and-shaders
title: 04 · 3D 渲染管线、GLSL 着色器与零 GC 特效池模块
module: render-vfx
sources:
  - src/xianxia/scene.ts
  - src/xianxia/render/shaders.ts
  - src/xianxia/render/textures.ts
  - src/xianxia/render/vfx.ts
  - src/xianxia/render/instancedPools.ts
  - src/xianxia/render/vfxRedesigned.ts
  - src/xianxia/core/vfxBudgetDirector.ts
version: 0.12.5
tags: [threejs, shaders, glsl, textures, vfx, instancing, instanced-pools, bloom, drawcalls]
---

# 04 · 3D 渲染管线、GLSL 着色器与零 GC 特效池模块

> 返回总索引：[[README]] · 关联模块：[[05_skill_vfx_and_combo_design]] · [[01_architecture_core]]

---

## 一、 渲染管线与灯光基调（`engine.ts` + `scene.ts`）

- **色彩与后处理**：`ACESFilmicToneMapping`（`toneMappingExposure = 1.08`）+ `EffectComposer`（`RenderPass` → 半分辨 `UnrealBloomPass(strength=0.36, radius=0.34, threshold=0.85)` → `OutputPass`）。
- **视觉基因锚点（融合原画选型画册）**：45° 等距高俯视微缩 2.5D 暗黑仙侠沙盘（主角占屏高约 7%，留足超大立体割草空间；兼取 `concepts/14` 水墨朱砂黑金、`concepts/16` 暗黑史诗渡劫与 `concepts/19` 高俯视海量割草清晰度）；横屏 `FOV = 35°`、竖屏 `FOV = 44°`。
- **最新实机基准（Round 11–12）**：横屏 `1280×720` 高画质 **`116–123 DrawCalls` · 均帧 `3.8–3.9 ms` · P99 `13.2 ms`**；竖屏 `390×844` **`105–116 DrawCalls`**，`dist-minigame/` 首包 **`1.79 MB`（占 4 MB 上限 44.72%）**。
- **场景合批（`scene.ts`, 2,416 L）**：`batchStaticMeshesInRoot()` 将 ~400 个青云山门/石桥/松柏/灯笼静态网格按 `(material, castShadow, receiveShadow)` 合批为 ~30 DrawCall；12 朵飘云合批为 2 个 `InstancedMesh`；135 颗浮空灵气尘走单 `THREE.Points` GPU 着色器。
- **角色/妖潮混搭（HD-2D）**：主角、3 类灵塔与 5 大 Boss 采用 `rotation.x = -0.66, rotation.y = -0.14` 倾斜立绘牌 + 径向接触影；600 小怪采用 2×2 图集单 DrawCall 公告板着色器（`createMinionSpriteInstancedMaterial`）。

---

## 二、 15 套自定义 GLSL 着色器目录（`render/shaders.ts`）

### A. 实机基础着色器（1–10）

| # | 工厂函数 | 用途 | 混合模式 | 性能/设计备注 |
| :-: | :--- | :--- | :---: | :--- |
| 1 | `createFlameVortexShaderMaterial` | 八卦火域双层螺旋火焰漏斗 | Additive | 双 4-octave FBM（`docs/05` 规划改 128×128 噪声贴图查表降 75% 片元） |
| 2 | `createFresnelShieldShaderMaterial` | Boss 六边形晶格护盾 + 小怪冰笼（兼容 `USE_INSTANCING`） | Additive | 含 `uCrack` 碎裂脉动；小怪冰笼后续可降为 8 面简模 |
| 3 | `createMinionSpriteInstancedMaterial` | 600 小怪单 DC 2×2 图集公告板 | Opaque (`discard`) | `aFlash > 0` 白闪受击、`< 0` 冰晶冻结着色 |
| 4 | `createFlipbookMaterial` | 4×4（16 帧）水墨烈焰爆散翻页贴图 | Additive | 帧间 `mix` 平滑过渡，峰值触发选择性 Bloom |
| 5 | `createEnergyRibbonShaderMaterial` | 飞剑丝带、冰龙寒雾拖尾、全池雷链光束 | Additive | 宽向白芯羽化 + 尾部指数消融 + 流光波纹 |
| 6 | `createWaterCrystalShaderMaterial` | 12 节冰龙龙体、冰矛、玄冰龙吟爆冰笋 | Crystal (depthWrite) | 流动水焦散 + 冰白 Fresnel 锐边 |
| 7 | `createTidalWaveShaderMaterial` | 极寒冰潮 3D 卷曲海啸浪墙 | **NormalBlending** | 顶点着色器浪尖涌动；非累加防止大面积白屏 |
| 8 | `createFrostGroundShaderMaterial` | 冰霜地块与碎冰有机融化消融 | **NormalBlending** | 配合 `uLifeRemain` 边缘先融、裂纹后散 |
| 9 | `createElementalFieldGroundShaderMaterial` | **288 格单 DC 五行灵脉场地面复合** | **NormalBlending** | 加权合成冰/火/雷/毒/闪，四层重叠也绝不白屏 |
| 10 | `createInstancedShockwaveShaderMaterial` | 16 槽单 DC 实例化空心双环震荡波 | Additive | 零运行期 `RingGeometry` 分配 |

### B. 本次新增重设计着色器（11–15，位于 `render/shaders.ts` 尾部）

| # | 工厂函数 | 赋能特效 | 核心视觉突破 |
| :-: | :--- | :--- | :--- |
| 11 | `createBlackHoleAccretionShaderMaterial` | **虚空黑洞 V2 / 星炎超新星** | 对数螺旋吸积臂 + 爱因斯坦光子环 + `uEmpower (0→1)` 平滑熔变日冕超新星 |
| 12 | `createLotusFlameShaderMaterial` | **太古炎炉 / 红莲业火阵** | 莲瓣轮廓遮罩 + 火焰叶脉 + 顶点呼吸摇曳 + `uCollapse` 末期向心收束 |
| 13 | `createThunderPillarShaderMaterial` | **九霄天雷柱 / 太虚紫霄劫** | 双螺旋高速下泻等离子电柱 + 轴向中心防过曝衰减 + 高频闪雷 |
| 14 | `createMagmaRockShaderMaterial` | **五指镇压 / 天降陨星 V2 / 熔岩震爆** | 3D 脊线噪声熔岩裂纹玄武岩核 + 脉动熔岩光缝 + 热浪 Fresnel 边 |
| 15 | `createChakramDiscShaderMaterial` | **旋风剑轮 / 烈焰风火轮 / 玄冰霜轮** | 径向三弧高速旋转风刃动态模糊光盘，支持穿火/穿冰实时染色 |

---

## 三、 9 种程序化 Canvas 贴图（`render/textures.ts`, 1,492 L）

1. `loadSpriteTexture(url)`：缓存加载 `public/assets/sprites/*.png`（sRGB + 三线性 Mipmap + anisotropy 4）。
2. `createStoneTileTexture()`：512×512 无缝青石板（回纹浮雕、青苔、裂纹、2400 矿物噪点）。
3. `createBaguaTexture(css)`：512×512 先天八卦太极莲纹。
4. `createGlowParticleTexture()`：128×128 柔光粒子核。
5. `createSlashCrescentTexture()`：256×256 弯月水墨剑气斩弧。
6. `createRuneCircleTexture(css)`：512×512 八芒道纹阵圈。
7. `createExplosionFlipbookTexture()`：512×512 4×4 爆炸翻页图集（3px 防渗边）。
8. `createFrostIceTexture()`：512×512 低透明度冰川裂纹冰板（供 288 格场域采样）。
9. `createSwordSealTexture(css)`：512×512 八向剑阵法印。

> **Gotcha**：`textures.ts` 缓存了离屏 `HTMLCanvasElement`，但每次调用仍创建新 `THREE.CanvasTexture`，故必须通过 `vfx.ts` 的 `getCached*Texture()` 包装函数复用；另外其直接依赖 `document.createElement('canvas')`，原生小游戏去 DOM 阶段需改为 `platform.createOffscreenCanvas()`。

---

## 四、 8 大零 GC 单 DC 特效池（`vfx.ts`, 4,537 L + `instancedPools.ts`, 1,231 L）

Round 11 已将原 4 套多 DrawCall 爆发/残影特效全部重构进 **`src/xianxia/render/instancedPools.ts`**（**82 DC → 4 DC，直省 78 DrawCalls**），并把小怪冰笼替换为 `createFastMinionIceGeometry/Material`（8 面 `OctahedronGeometry(0.86,0)`，顶点数 **-90%**，`FrontSide` 无 `atan`/六边形 SDF）：

| 池化系统 | 容量 | 实机 DrawCall | 说明与最新状态 |
| :--- | :---: | :---: | :--- |
| `GlowBurstSystem` (`vfx.ts`) | `1500` 粒子 | **1 DC** | 全零 GC TypedArray；空闲跳过 GPU 上传 + `VfxBudgetDirector` `particleScale` 缩放 |
| `SwordRibbonSystem` (`vfx.ts`) | `128` 丝带 × 11 点 | **1 DC** | 平均切线无缝轨；`L1+` 自动关闭 `isChild` 子剑丝带 |
| `DynamicBeamPool` (`vfx.ts`) | `420` 光束段 | **1 DC** | 驱动雷链、天雷、冲刺轨迹、牵引束、冰面导电弧与万剑天雷网 |
| `InstancedShockwavePool` (`vfx.ts`) | `16` 空心双环 | **1 DC** | 全零 GC 实例化震荡波 |
| `InstancedSlashArcPool` (`instancedPools.ts`) | `28` 斩弧 | **1 DC** *(28→1)* | `renderOrder = 18`，支持 `spawn / spawnSlash / spawnCrossSlash` |
| `InstancedFlipbookExplosionPool` (`instancedPools.ts`) | `26` 爆炸 | **1 DC** *(26→1)* | `renderOrder = 19`，4×4 翻页图集 + GPU 侧 Billboard |
| `InstancedCastSealPool` (`instancedPools.ts`) | `12` 剑阵印 | **1 DC** *(12→1)* | `renderOrder = 14`，支持贴地法印与 `spawnVerticalHalo()` 背后竖立八卦光环 |
| `DashGhostInstancedPool` (`instancedPools.ts`) | `16` 冲刺残影 | **1 DC** *(16→1)* | `renderOrder = 16`，彻底消灭冲刺运行期 `new/dispose` |

- **资源回收契约**：动态新建的 3D 特效组必须用 `disposeVfxObject(root)` 释放，该函数自动跳过标有 `userData.shared = true` 的共享单位几何体与缓存贴图。
- **V2 重设计库与 P0 换血底座**：`src/xianxia/render/vfxRedesigned.ts` 独立封装首批重设计预览构建器；Round-2 / P0 将按 [[09_xianxia_culture_and_skill_vfx_codex]] 引入 **敦煌矿物三段色板 + 6+1 张离屏 Canvas 公共纹理 + `vfxGeometry.ts` 反原语合批工厂** 进行彻底美术换血（单技能严控 ≤ 6–8 DC，0 KB 静态包体增量）。
