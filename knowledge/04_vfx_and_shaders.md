---
id: kb-04-vfx-and-shaders
title: 04 · 3D 渲染管线、GLSL 着色器与零 GC 特效池模块
module: render-vfx
sources:
  - src/xianxia/scene.ts
  - src/xianxia/render/atmosphere.ts
  - src/xianxia/render/assets.ts
  - src/xianxia/render/shaders.ts
  - src/xianxia/render/textures.ts
  - src/xianxia/render/texturePolish.ts
  - src/xianxia/render/vfx.ts
  - src/xianxia/render/instancedPools.ts
  - src/xianxia/render/vfxGeometry.ts
  - src/xianxia/render/vfxSculptedModels.ts
  - src/xianxia/render/vfxRedesigned.ts
  - src/xianxia/core/vfxBudgetDirector.ts
  - scripts/bake-vfx-v2.py
version: 0.19.0
updated: 2026-12-15
tags: [threejs, atmosphere, pbr, matcap, shaders, glsl, textures, vfx, instancing, bloom, drawcalls]
---

# 04 · 3D 渲染管线、GLSL 着色器与零 GC 特效池模块

> 返回总索引：[[README]] · 关联模块：[[05_skill_vfx_and_combo_design]] · [[01_architecture_core]]

---

## 一、 渲染管线、七柱氛围引擎与明朗仙山光照（`engine.ts` + `scene.ts` + `render/atmosphere.ts`）

- **色彩、曝光与后处理（Web vs 9:16 原生小游戏）**：
  - `ACESFilmicToneMapping`：Web 端曝光 **`1.26`**（配 `RoomEnvironment` PMREM IBL `environmentIntensity = 1.42`）+ `EffectComposer`（`RenderPass` → 半分辨 `UnrealBloomPass(strength=0.36, radius=0.38, threshold=0.85)` → `OutputPass` → `ShaderPass(GuochaoFilmicGradeShader)`）；
  - 9:16 原生零 DOM 端：曝光 **`1.34`**，自动启用 `liteMaterialMode = true`（省去 `RoomEnvironment` PMREM，改为 4 颗 AI 烘焙 256² **MatCap** 通过 `attachLiteMatcapSheen()` 注入 `outgoingLight` 预色调映射阶段），同时自动施加天光 `×1.24` / 日光 `×1.12` 补亮，确保双端同样清朗通透。
  - **去黑化调色策略**：`GuochaoFilmicGradeShader` 采用暗部柔和提亮（`pow(..., 0.93)`）+ 青金微暖高光分离 + `+7%` 鲜活饱和度 + 极轻柔边缘暗角（`0.07–0.16`，sRGB 精确空间混合，绝不压死暗部）；同步减薄地板 `courtyardVignette` 与小程序 HUD/大厅渐变。
- **7 柱 100% GPU 氛围导演系统（`src/xianxia/render/atmosphere.ts`，0 KB 额外贴图）**：
  1. `REALM_ATMOSPHERE_SPECS`：6 大秘境（青云/炎谷/玄冰/毒泽/剑冢/混沌）清朗仙山金晖色盘（`hemiIntensity 1.35–1.48`、`sunIntensity 2.80–3.05`、清透青岚雾 `fogDensity 0.0044–0.0048`）；
  2. `createSanctuaryGodRays()`：1-DC 5 束斜射体积仙光（随视角平滑羽化）；
  3. `createCourtyardEdgeMist()`：1-DC 桥栏与东侧妖峡滚动云岚（中场 100% 清透，省电档自动隐藏）；
  4. `createBrazierFlamesAndEmbers()`：2-DC 6 盏宫灯/火盆动态摇曳火舌 + 54 颗螺旋升腾火星 + 双谐波火光脉动；
  5. `createSanctuaryWardShaderMaterial()`：山门护山结界六边形道纹光幕（含受击涟漪 `uFlash` 与低血绯红心跳 `uLowHp`）；
  6. `createEnhancedAmbientMotes()` + `createDriftingCourtyardPetals()`：185 颗境界感知灵尘（采样 2×2 `hitParticlesAtlas`）+ 42 片 3D 翻滚青叶/花瓣；
  7. `diorama.updateAtmosphere()` 实时战斗情绪导演：Boss 降临/狂暴深绯雷暴深化、太极剑心 6s 仙金升华辉光、低血警戒脉冲。
- **底图与建筑清朗校准**：地面青石板 `mat_floor_albedo.jpg`（含 0-KB self-`bumpMap` 浮雕）与远景 360° 水墨天际线 `env_horizon_ink_vista.jpg`（`toneMapped: false`）均完成非破坏性曲线提亮，城墙/桥身/琉璃碧瓦/朱漆柱/山崖/青松全线提亮对标 `concepts/19`；英雄 12 把绕身飞剑升级为单网格高精八面汉剑 PBR（绕身剑 DrawCall 降低 75%）。
- **包体与合规基线（v0.19.0 实测）**：`dist-minigame/` 主包 **`1.94 MB`（1,990.94 KB <= 2.00 MB 快开目标，占 4 MB 上限 48.61%）**，`subpackages/vfx_pbr/` **`1.68 MB`**，`subpackages/meta_art/` **`0.39 MB`**，Pure-IAA 合规扫描 **0 违规**。
- **HD-2D 角色/妖潮混搭**：主角、4 灵塔图集（`towers_atlas.png`）、8 灵兽图集（`beasts_atlas.png`）与 9 大山海经 Boss 采用倾斜立绘牌 + 径向接触影；600 小怪采用 4×2 山海经图集（`minions_atlas.png`）单 DC 公告板着色器。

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

### C. 反原语与水墨通道着色器（16–19）与最新升级（`shaders.ts`）

| # | 工厂函数 | 赋能特效 | 核心视觉机制 |
| :-: | :--- | :--- | :--- |
| 16 | `createInkSmokeUnderlayShaderMaterial` | 剑域 / 万剑阵 / 玄冰爆 / 合道超武 | `NormalBlending` 深墨烟/焦炭底衬（笛卡尔旋涡，消除极坐标 `atan` 硬缝），防 Additive 糊白 |
| 17 | `createPainterlyErosionRibbonMaterial` | 巨剑双翼 / 剑域光柱 / 苍龙须与缠身寒风带 | 采样 `vfx_ribbon_packed.webp`（R 狂草飞白 / G 炽亮脊核 / B 墨星火花）+ 敦煌三段色溶解 |
| 18 | `createSculptedMineralArtifactMaterial` | 青铜炎炉 / 翻天印 / 浑天仪 / 冰晶簇 | 世界空间法线/视图对齐 Fresnel + 商周云雷浮雕/二十八宿星刻自发光 |
| 19 | `createGroundScorchGlyphShaderMaterial` | 巨剑劈地 / 陨石 / 翻天印 / 合道落点 | 采样 `vfx_scorch_packed.webp`（R 焦坑 / G 炽裂地缝 / B 崩碎石块）+ 2×2 篆印叠加 |
| 5* | `createEnergyRibbonShaderMaterial(mode)` | `'sword'` 飞剑尾迹 / `'lightning'` 雷链与天雷柱 | **v0.19.0 升级**：彻底淘汰纯数学 `sin` 条纹！`'sword'` 采样狂草飞白，`'lightning'` 双层频闪采样 `vfx_lightning_arc.webp` 分形锯齿电弧 |

---

## 三、 AI 烘焙 PBR / 通道贴图管线（`render/assets.ts` + `scripts/bake-vfx-v2.py`）与程序化贴图

1. **AI 烘焙 `vfx_pbr` 分包核心资产（全部位于 `public/assets/vfx/`，自动拆入 `subpackages/vfx_pbr/` 共 `1.68 MB`，零主包占用）**：
   - **细密东方冰玉龙鳞 PBR 四件套**（`mat_dragon_{albedo,normal,roughness,emissive}`）：AI 手绘尖锐叠甲冰玉菱鳞（彻底废除旧版大圆鱼鳞与死白鱼肚）+ Scharr 法线与选择性冰芒自发光；
   - **玄铁大马士革剑钢 PBR 四件套**（`mat_sword_{albedo,normal,roughness,emissive}`）：真实折叠大马士革钢 + 商周云雷鎏金暗丝 + 严格对齐八面汉剑 UV 的镜面烧刃与星篆血槽；
   - **商周古青铜器 PBR 四件套**（`mat_bronze_*`）与 **青石广场底图**（`mat_floor_*`）；
   - **4 颗 AI 烘焙 256² MatCap 球**（`matcap_{sword_steel,ancient_bronze,ice_jade,imperial_gold}.webp`，共 `18.2 KB`）：驱动无 IBL 移动端金属/冰玉高光；
   - **手绘技能通道/翻页/笔触套件**：`vfx_ribbon_packed.webp`（狂草水墨飞白气浪）、`vfx_scorch_packed.webp`（崩石裂地古纹）、`vfx_lightning_arc.webp`（无缝高压锯齿天雷电弧）、`vfx_daoist_seal.webp`（八剑八卦阵印）、4 套 4×4 爆炸翻页图集（`vfx_flipbook_{fire,frost,thunder_void,venom_wood}.webp`）、`vfx_parry_wave_brush.webp`、`vfx_slash_arc_brush.webp`、`vfx_hit_particles_atlas.webp`（2×2 墨烟/四角星芒/符灰/冰晶）；
   - **可选 `.glb` 高模热插槽**：`attachOptionalGlbOverride()` 支持 6 槽位（`sword_han / sword_grand / dragon_head / furnace_bronze / pantian_seal / armillary_sphere`）零代码无缝覆写。
2. **程序化离屏 Canvas 贴图（`render/textures.ts`）**：全量迁移至 `platform.createOffscreenCanvas()` 兼容零 DOM 原生小游戏，涵盖高台青石板、八卦/道纹/剑印、流动噪声、星芒、霜冰裂纹与古青铜纹带。

---

## 四、 8 大零 GC 单 DC 特效池与雕塑模型库（`vfx.ts` + `instancedPools.ts` + `vfxSculptedModels.ts`）

- **8 大单 DC 特效池**：`GlowBurstSystem`（1500 粒子，已接入 2×2 `hitParticlesAtlas` `aCell` 采样）、`SwordRibbonSystem`（128 狂草飞白丝带）、`DynamicBeamPool`（420 段手绘锯齿电弧）、`InstancedShockwavePool`（16 双环）、`InstancedSlashArcPool`（28 水墨斩弧）、`InstancedFlipbookExplosionPool`（26 4×4 翻页爆散）、`InstancedCastSealPool`（12 剑阵印）、`DashGhostInstancedPool`（16 书法破招剑波，已淘汰旧版 5 面圆锥）。
- **高精雕塑模型库（`vfxSculptedModels.ts` · v0.19.0 重构）**：
  - **东方苍龙（彻底告别胖头鱼）**：瘦削方吻鳄首（`rx: 0.16–0.44`，30° 咆哮张口含旋转龙珠）+ 独立霜玉/鎏金 4 叉鹿角、8 枚獠牙与龙鬃（`createDragonHornAndCrestGeometry`）+ 20:1 修长 44×14 蛇龙躯干（`16.8m`，`r: 0.26–0.43`）+ 4 只 3D 实心立体龙爪 + 1-DC 绕身水墨寒风气带；
  - **全线仙剑升维**：`createFlyingSwordGeometry()`（2.42m 纤锐普攻剑）、`createHeroHanJianGeometry()`（2.58m 八面汉剑，绕身剑/万剑/剑域共用）与 `createMonumentalGrandSwordGeometry()`（7.4m 破空巨剑，全面清除球体/糖葫芦圆环，改雕八角棱面饕餮剑格与双层龙翼）；
  - **残余裸几何清零**：剑域 8 根裸圆柱改为交叉狂草剑气光柱，冰潮与玄冰爆裸圆锥全部替换为非对称雕琢冰晶簇（`createCrystalClusterGeometry`）。
- **资源回收与 WebGL2 安全红线**：所有动态特效统一走 `disposeVfxObject(root)` 回收（自动跳过 `userData.shared`）；所有 `transparent + DoubleSide` 材质必须加 `forceSinglePass: true`；GLSL `pow()` 底数必须 `max(0.0001, ...)`。
