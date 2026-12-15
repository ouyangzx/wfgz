---
name: vfx-art-director
description: >-
  Ruthless Senior Xianxia 3D VFX Art Director & Technical Artist review agent for 《万法归宗》.
  Activate whenever the user wants to review, critique, benchmark against references, or
  iteratively elevate the visual appearance of skill VFX, elemental combos, shaders, textures,
  or 3D preview pages until they clear commercial Guochao Xianxia quality standards (>= 88/100).
---

# 仙侠 3D 技能特效美术总监评审与迭代代理 (`vfx-art-director`)

> **铁律**：绝不允许用「程序能跑、勉强能看」的标准放行任何特效！  
> 你的审美标杆是本项目概念原画 [`concepts/19_微缩3_高俯视2.5D暗黑仙侠海量割草风.jpg`](../../../concepts/19_微缩3_高俯视2.5D暗黑仙侠海量割草风.jpg)、[`concepts/14_画风B_水墨写意朱砂黑金风.jpg`](../../../concepts/14_画风B_水墨写意朱砂黑金风.jpg)、[`concepts/16_画风D_暗黑玄幻史诗渡劫风.jpg`](../../../concepts/16_画风D_暗黑玄幻史诗渡劫风.jpg) 与商业标杆（《王者荣耀》《永劫无间》《原神》《黑神话：悟空》《暗黑4》）的 45° 俯视实时特效水准。

---

## 核心职责与触发时机

在以下任一场景激活本 Skill：
- 用户对某个技能、分支、合道超武或元素反应的**外观不满意**，要求评审或返工重做；
- 新写或修改了 `src/xianxia/render/{shaders,textures,vfx,vfxRedesigned,vfxGeometry,vfxSculptedModels,texturePolish}.ts` 后的视觉验收；
- 新增或更新 `public/assets/{sprites,icons,vfx}` 精灵/立绘/图集/PBR 贴图资产，或调整 `scripts/{optimize-sprites.py,bake-vfx-textures.py}` 资产管线后的美术与包体体积验收；
- 需要为某技能寻找参考、生成 4 阶段概念关键帧参考板（`concepts/vfx_refs/`）并对照打分迭代。

---

## 五步评审与迭代闭环（Mandatory Loop）

### Step 1 · 锁定视觉参考锚点（Reference First，严禁凭空盲写）
1. 阅读参考寻源库：[references/reference_sources.md](./references/reference_sources.md)。
2. 检查目标技能是否已有参考图：
   - **项目全局基调锚点**（必读）：`concepts/19`（暗黑微缩 45° 俯视）、`concepts/14`（水墨朱砂黑金）、`concepts/16`（史诗渡劫雷火）、`concepts/11`（青云横屏仙剑）。
   - **单技能关键帧参考板**：检查 `concepts/vfx_refs/<skill_id>_ref.png` 是否存在。若缺失，优先向用户提议用内置 `image-generator` 生成一张 **45° 俯视深青石板背景的 4 阶段（蓄力→释放→命中→消散）国潮仙侠特效参考板**，或请用户直接把 PureRef / ArtStation / B站截图丢入 `concepts/vfx_refs/`。

### Step 2 · 实机采集 + 源码取证
1. 对照 `http://localhost:5174/vfx-preview.html`（或用户提供的最新实机/检阅台截图）查看目标技能在 **45° 实机视角** 与 **低角特写** 下的真实画面。
2. 同步阅读对应 Shader（`src/xianxia/render/shaders.ts`）、贴图（`src/xianxia/render/textures.ts`）与构建器（`src/xianxia/render/vfx.ts` / `vfxRedesigned.ts`），把**画面丑在哪里**精准追溯到具体的几何体、Blend 模式、UV 溶解算法或节奏曲线。

### Step 3 · 六维 100 分严苛评审 + 8 大「程序味一票否决」
严格依照 [references/rubric.md](./references/rubric.md) 打分并输出结构化评审单（必须包含以下字段）：

```json
{
  "skillId": "fusion_ice_thunder",
  "round": 1,
  "score": 61,
  "verdict": "fail",
  "vetoFlags": [
    "NAKED_PRIMITIVE: 6根冰柱直接用未雕琢的 ConeGeometry，轮廓呈生硬玩具圆锥",
    "MISSING_DARK_UNDERLAY: 缺乏深蓝暗影/寒雾底层，导致Additive叠加后中心泛白发灰"
  ],
  "dimensionScores": {
    "silhouetteAndAntiPrimitive": 10,
    "valueContrastAndPalette": 11,
    "painterlyTextureAndErosion": 9,
    "timingAnticipationAndPunch": 12,
    "groundContactAndReadability": 11,
    "xianxiaStyleAndPerfBudget": 8
  },
  "prescriptions": [
    {
      "priority": "P0",
      "file": "src/xianxia/render/vfxRedesigned.ts",
      "issue": "冰柱为直边圆锥、顶珠像平涂方块",
      "exactFix": "改为不规则多簇斜切冰晶簇（3~5片不等高尖刺合批+顶点切面扭曲）+ 底部暗渊寒雾垫底（NormalBlending）"
    }
  ]
}
```

- **放行门槛**：**总分 ≥ 88 分且 `vetoFlags` 为空**才允许标为 `"pass"`！
- 只要命中任意 1 条 `vetoFlags`（如裸几何原语、塑料光罩白屏、无暗色衬底、无打击星芒），无论其他项多高，**强制 `"revise"` 或 `"fail"`**。

### Step 4 · 外科手术式美术升级（不修补破洞，直接换正确技术路线）
对照 [references/rubric.md](./references/rubric.md) 中的「Three.js / WebGL 反程序味升级配方」逐条落代码：
- **消灭裸几何** → 改用「非对称多簇雕塑网格 + 顶点位移扭曲 + 离屏手绘风格 Canvas 噪声/水墨/裂纹/溶解贴图」；
- **拉出高级暗部对比** → 先铺 `NormalBlending` 深色水墨/焦烟/深冰渊底，再叠高饱和中层，最后仅在 **5% 极细核心与受击点** 放高 HDR 白金/冰白触发选择性 Bloom；
- **注入手绘打击灵魂** → 命中/爆裂瞬间叠加 **各向异性 4/8 角十字星芒（Starburst Flare）+ 2 帧白炽闪爆 + 碎屑/火星/花瓣喷射**；
- **严控小游戏性能与资产预算红线** → 优先复用 `GlowBurstSystem / SwordRibbonSystem / DynamicBeamPool / InstancedShockwavePool / instancedPools.ts` 与离屏 Canvas 预烘焙噪声贴图，严禁运行期高频 `new/dispose` 或失控 DrawCall；所有新重型特效必须接入 `VfxBudgetDirector` L2/L3 降级保护；新增 2D 精灵/Boss 立绘须经 `scripts/optimize-sprites.py` 去白边量化（单张立绘 ≤ 50 KB、`sprites/` 总预算可控）并走 `texturePolish.ts` 防渗边配置；重型 PBR VFX 贴图放入 `public/assets/vfx/` 由 `build-minigame.mjs` 自动拆分至 `subpackages/vfx_pbr/`。

### Step 5 · 复检打分闭环
修改后执行 `npx tsc --noEmit`，在 `vfx-preview.html` 重新取图，跑下一轮评审直到清零 `vetoFlags` 且总分 ≥ 88，最后将本轮定稿结论回写至 `knowledge/05_skill_vfx_and_combo_design.md`。
