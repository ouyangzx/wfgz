---
id: kb-05-skill-vfx-and-combo-design
title: 05 · 技能特效总体规划、组合视觉特征体系与重设计规范
module: vfx-combo-design
sources:
  - src/xianxia/render/shaders.ts
  - src/xianxia/render/vfx.ts
  - src/xianxia/render/vfxRedesigned.ts
  - vfx-preview.html
  - src/vfxPreview/catalog.ts
  - src/vfxPreview/main.ts
version: 0.12.5
tags: [vfx-design, combo-features, redesign, shaders, readability, preview-studio]
---

# 05 · 技能特效总体规划、组合视觉特征体系与重设计规范

> 返回总索引：[[README]] · 关联模块：[[02_skills_and_evolution]] · [[03_causality_and_elements]] · [[04_vfx_and_shaders]] · [[09_xianxia_culture_and_skill_vfx_codex]]  
> **实机 3D 交互预览页**：启动 `npm run dev` 后打开 **`http://localhost:5173/vfx-preview.html`**（支持旧版 vs 重设计新版实时切换、Lv.1/Lv.3/Lv.5 分阶检阅、7×5×5×5 组合特征实验室与 FPS/DrawCall 实时监控）。

---

## 一、 视觉可读性四层分级语法（Visual Hierarchy Grammar）

面对 **600 小怪同屏 + 多技能自动齐发 + 因果连锁** 的极端密度，特效规划必须遵守 **「四层亮度与形态分工」**，确保屏幕中央永远能一眼看清主角、Boss 红圈与当前触发的组合机制：

| 层级 | 内容归属 | 空间高度 `y` | 混合模式 & 亮度红线 | 视觉职责 |
| :-: | :--- | :-: | :--- | :--- |
| **Layer 0 · 地脉底纹** | 288 格元素场域、冰霜长河、焦土裂纹 | `0.06 – 0.09` | **必须 `NormalBlending`**，总 alpha ≤ `0.76`，**绝不触达 Bloom 0.85** | 提供“这里有冰/火/雷/毒”的清晰地面背景，不抢主战场焦点 |
| **Layer 1 · 阵法与主体载体** | 冰龙、火龙卷、太古炎炉、八卦剑域、黑洞、灵塔光栅 | `0.10 – 4.50` | 实体核心走 **Opaque / Crystal Shader**，外环光晕走低透明度 Additive (`0.25–0.65`) | 以**强辨识度 3D 轮廓剪影**而非亮度区分技能与分道流派 |
| **Layer 2 · 组合淬刃与弹道特征** | 飞剑、旋风剑轮、万剑追踪丝带、冰火附魔变色、牵引能量束 | `0.95 – 2.80` | 剑体清晰 + 羽化丝带白芯（`SwordRibbonSystem`） | 让玩家在 0.2 秒内读出“飞剑穿火变大/变色了”、“冰雷连成电网了” |
| **Layer 3 · 爆裂高潮与合道天劫** | 7 元素反应（含青木灵丹超/烈绽放）、Lv.5 圆满终结、5 大合道法相、50 连击天道审判 | `0.15 – 16.0` | 短促峰值 HDR（`> 0.95` 触发选择性 Bloom，`0.25–0.55s` 迅速衰减） | 制造瞬间爽感冲击波、十字斩芒与全屏记忆点，但不长驻糊屏 |

---

## 二、 七大元素视觉基因表（Element Visual DNA）

无论技能载体或 AI 自创神通如何混搭，**主元素**决定以下 5 项不可混淆的视觉基因：

| 元素 | 主色 / 高光色 | 几何轮廓语言（Shape Language） | 拖尾与粒子动力学 | 地面残留特征 |
| :--- | :--- | :--- | :--- | :--- |
| **⚔️ 金 `metal`** | `#FFCF56` / `#FFFCE8` | 锐利菱面剑刃、八芒星印、尖锐弯月斩弧 | 高速细长羽化金芒 + 金属火花斜飞 | 八芒剑阵印 / 金痕锐地*(2.0)* |
| **🌿 木 `wood`** | `#4ADE80` / `#A3E635` | 有机藤蔓曲线、膨胀发光毒孢球囊 | 缓慢上浮飘散毒孢微粒 | 墨绿碧光毒瘴波动 |
| **💧 水 `water`** | `#38BDF8` / `#E0F2FE` | 多棱透明冰晶锥、卷曲海啸墙、六边形霜晶格 | 水焦散高光 + 低温横向寒雾 | 透明冰川裂纹长河（可见下方青石） |
| **🔥 火 `fire`** | `#FF5A26` / `#FDE047` | 螺旋升腾焰舌、盛开红莲火焰瓣、沸腾火星 | 上升旋涡余烬 + FBM 舔舐焰尖 | 焦黑地缝中的流动岩浆脉络 |
| **⛰️ 土 `earth`** | `#D99B43` / `#FFE066` | 棱角粗糙玄武岩块、镇魔金环、放射地裂 | 重力下坠岩屑 + 低空尘暴扩散环 | 焦黑弹坑 + 7 道发光地裂纹 |
| **⚡ 雷 `thunder`** | `#C084FC` / `#E0F2FE` | 锯齿折线电弧、螺旋等离子柱、棱角节点 | 高频频闪（44–52 Hz）+ 瞬时跳跃支弧 | 跳动蓝紫导电脉络 |
| **🌀 虚空 `void`** | `#818CF8` / `#E9D5FF` | 纯黑视界球、对数螺旋吸积盘、垂直引力透镜环 | **反重力向心螺旋内吸星尘**（唯一向内收束粒子） | 旋转深空紫印引力场 |

---

## 三、 不同组合特征视觉体系（Composable Feature Visual Matrix）

本游戏核心差异化在于 **「载体 × 弹道 × 场域淬刃 × 因果词条 × 反应 × 合道」** 的组合爆炸。每叠加一层组合特征，必须通过**独立视觉通道**表达，避免互相覆盖成一团光球：

### 3.1 弹道轨迹组合特征（Trajectory Visual Signatures）

| 弹道 | 几何与动态辨识特征 | 拖尾特征 |
| :--- | :--- | :--- |
| `straight` 疾行直刺 | V 字雁行阵齐发，剑体稳定指前 | 笔直尖锐针状金芒丝带 |
| `homing` 御剑追踪 | 剑身随转角灵动偏航，平滑大弧切入目标 | 较长柔性羽化弧带 |
| `boomerang` 旋风剑轮 *(重设计)* | **三剑 120° 成轮 19 rad/s 自转 + GLSL 风刃动态模糊盘** | 双倍宽度旋风拖影 + 折返点短暂停顿闪光 |
| `slither` 游龙蛇行 | 多节波浪扭动主体沿正弦 S 形推进 | 24 点宽幅寒雾/灵气长带 + 同步涂抹 288 格长河 |
| `seek_chain` 万剑归宗 *(新设计)* | **背后 160° 竖立八芒剑环悬剑蓄势 → 波浪扬弧 → 穿敌急转折返** | 锁敌细金丝预瞄 + 弯道加密采样弧带 + **拐点必绽十字星芒** |

### 3.2 场域淬刃与跨法术联动特征（Field Infusion & Synergy Signatures）

| 组合机制 | 触发瞬间的“状态跃迁”视觉特征 | 持续期外观变化 |
| :--- | :--- | :--- |
| **🔥⚔️ 剑过火海** | 穿过火域瞬间爆出小型烈焰翻页火花 + 火星溅射 | 剑体/剑轮体积 **×1.35**、色板熔变炽橙 `#FF5A26`、剑轮升级为**烈焰风火轮**、丝带加宽至 `0.44` |
| **❄️⚔️ 玄冰剑气** | 穿过冰道瞬间迸出冰青星芒 | 剑体/剑轮淬炼为晶青 `#67E8F9`、剑轮升级为**玄冰霜轮**；命中冻结目标触发白青斩弧 + 碎冰溅射 |
| **❄️⚡ 冰面导电** | 雷链击中冰河瞬间触发 BFS 沿冰道拉出多段青紫高频折线电弧 | 地面冰场叠加跳动蓝紫电脉 + 触发六边形超导晶笼 |
| **🌀🔥 黑洞吞火** | 火域与黑洞间拉出**橙+紫双色弧形吞噬能量束**，随后中心绽放十字星爆 | 黑洞吸积盘着色器 `uEmpower` 从 `0→1` 熔变**星炎日冕超新星**（体积 ×1.45、内吸颗粒全染熔金橙） |
| **⛩️⚡ 阵塔协击 / 三塔大阵** | 塔顶向命中点拉出高拱紫金能量束；三塔闭环时地脉升起紫金三角面 + 阵心八卦光柱 | 持续升腾紫金双色灵气柱，进入合道「万碑御剑天罗」时三塔同步射出金紫镜像剑雨 |

### 3.3 五大因果触发词条徽记（Trigger Visual Badges）

- **`on_hit_split` 命中分裂**：命中点炸出扇形白金火花，立刻分裂 3 枚较小高饱和追踪子刃（细丝带以区分主剑）。
- **`on_kill_explode` 连环尸爆**：0.13s 延迟后引爆翻页爆散波 + 元素震荡环，形成肉眼可见的“哒-轰-轰-轰”连锁波纹推进。
- **`on_crit_lightning` 暴击引雷**：命中点垂直劈下细锐紫霄天雷 + 地面小道纹闪环（与重设计的粗壮「九霄天雷柱」形成清晰体量区分）。
- **`on_expire_nova` 终结剑环**：阵法/旋涡消散瞬间展开 360° 环形震荡波 + 12 道均布放射剑气。
- **`on_dash_cast` 身法共鸣**：冲刺路径拉出带分叉的粗元素能量弧 + 弧形弯月剑气斩波。

### 3.4 六大元素反应差异化轮廓（告别“换色同一爆炸球”）

在 `vfxRedesigned.ts#buildReactionBurstV2Mesh` 中，为 6 大反应分别赋予了 **0.2 秒即可分辨的独立 3D 轮廓**：
1. **⚡❄️ 极寒超导**：六边形 Fresnel 晶笼瞬展 + 4 路青紫分叉电弧链；
2. **❄️ 碎冰爆击**：8 枚多棱透明水晶冰片抛物线飞溅 + 白青十字斩芒；
3. **💨 极温蒸爆**：3 层层叠升腾的暖白/琥珀色**立体蒸汽云环（`NormalBlending` 防白屏）**；
4. **💥 雷火天劫**：紫红核心 0.1s 先内缩再暴烈炸开 + 同步垂直劈落天雷；
5. **🌋 熔岩震爆**：6 根熔岩裂纹玄武岩刺破土急刺 + 7 道发光裂地弹坑；
6. **☠️ 业火毒爆**：7 枚发光翡翠毒孢球囊膨胀升空破囊 + 碧绿毒雾震荡环。

---

## 四、 8 项重点重设计特效清单（Redesign Audit & Spec）

通过逐行审计现有 `vfx.ts`（4,537 L）与 `engine.ts`（6,749 L），以下 **8 处特效存在复用同质化或几何简陋痛点**，均已完成 **V2 重设计代码实现**（位于 `src/xianxia/render/shaders.ts` 着色器 #11–#15 与 `src/xianxia/render/vfxRedesigned.ts`）：

| # | 技能 / 流派 / 合道 | 旧版实机痛点 | 新版重设计方案（V2） | 实现入口 |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **🌋 太古炎炉 / 红莲业火阵** (`vortex_furnace`) | 与普通火龙卷完全同模 | 八角青铜鎏金炼妖炉 + GLSL 熔岩炉心 + 8/16 瓣红莲业火着色器（末期收束坍缩） | `buildAncientFurnaceMesh` |
| 2 | **🌀 虚空黑洞 / 星炎超新星** (`black_hole`) | 平涂黑球 + 静态圆环；吞火仅改 3 色值 | GLSL 对数螺旋相对论吸积盘 + 爱因斯坦垂直引力透镜环 + Fresnel 视界 + `uEmpower` 平滑超新星演进 | `buildBlackHoleV2Mesh` |
| 3 | **🌩️ 九霄天雷柱 / 太虚紫霄劫** (`thunder_pillar`) | 仅画 4 段细折线，像普通暴击雷 | 高空紫霄劫云漩涡 + GLSL 螺旋等离子天柱 + 3 道级联坠落镇妖环 + 地面放射焦雷裂纹 | `buildThunderPillarV2Mesh` |
| 4 | **⛰️ 五指镇压 / 天降陨星** (`meteor_slam`) | 裸十二面体 + 无贴图圆锥尾焰 | GLSL 3D 熔岩裂纹玄武岩星核 + 双层交叉镇魔金环 + 气动音爆锥 + FBM 炽焰尾流 | `buildMeteorSlamV2Mesh` |
| 5 | **🪃 旋风剑轮 / 风火轮** (`sword_tempest`) | 普通直飞剑往返，无轮刃感 | 120° 三剑高速自转立体剑轮 + GLSL 径向三弧动态模糊光盘（支持穿火/穿冰实时变色） | `buildChakramWheelMesh` |
| 6 | **🧊 玄冰陨笋 / 绝对零度** (`ice_meteor`) | 与双龙冰原完全同模 | 极速流线型多棱冰彗长枪 + 3 层音障环 + Lv.5 六边形 Fresnel「绝对零度」穹顶碎裂 | `buildIceCometLanceMesh` + `buildAbsoluteZeroDomeMesh` |
| 7 | **🗡️ 万剑归宗 · 凌霄剑阵** (`sword_myriad`) | Round 11 已实装三分支与零 DC 竖立八卦光环；需同步升级敦煌水墨高阶视觉 | 背后 160° 竖立八芒剑环 + 12/18 悬剑莲华阵 + 金丝预瞄 + 弧线齐射 + 穿敌折返十字星芒（含第 5 合道「九霄御剑天雷阵」） | `buildMyriadSwordArrayMesh` |
| 8 | **✨ 五大合道超武 + 七大差异化反应** | 合道缺专属复合法相；反应缺轮廓区分与白屏熔断 | 焚天剑阵、极导天狱、太阴剑河、万碑天罗、九霄御剑天雷阵 + 6 原反应差异化轮廓 + 第 7 反应「青木灵丹」三阶演化（详见 `knowledge/09`） | `buildFusion*Mesh` + `buildReactionBurstV2Mesh` |

---

## 五、 3D 交互式特效检阅台使用指南（`vfx-preview.html`）

- **启动方式**：运行 `npm run dev`，访问 **`http://localhost:5173/vfx-preview.html`**（不影响正式 `npm run build` / `build:minigame` 包体体积）。
- **核心功能**：
  1. **新旧 3D 实时切换**：在「重设计」页签下点击顶部悬浮胶囊 **`旧版实机 (Legacy)` / `重设计新版 (V2 ✨)`**，在同一青石广场 + 相同 Bloom/灯光管线下直接对比视觉提升；
  2. **Lv.1 / Lv.3 / Lv.5 阶梯检阅**：一键查看分道形态与满级法相圆满演出（如太古炎炉 Lv.5 双层红莲、黑洞 Lv.5 实机吞火演化、玄冰陨笋 Lv.5 绝对零度穹顶）；
  3. **组合特征实验室（Combo Lab）**：自由组合 **7 主元素 × 5 弹道 × 5 场域淬刃 × 5 多选因果词条**，即时在 288 格 GPU 灵脉场上验证组合视觉辨识度；
  4. **专业验收工具**：`45° 实机 / 低角特写 / 顶视可读 / 自动环绕` 4 视角、`0.25× / 0.5× / 1×` 慢放检查帧细节、目标妖潮木桩可读性测试、Bloom 开关与实时 `FPS / DrawCall / Triangles` 监控。
- **接入实机路径**：确认满意的 V2 方案后，只需在 `engine.ts` 对应的 `spawnVortexEffect / spawnMeteorEffect / spawnIceDragonEffect / execLightningChain` 中将旧 `build*` 替换为 `vfxRedesigned.ts` 的 V2 构建器（并在打包优化阶段按 `docs/05` Pack B 纳入 `AreaVfxPool` 预热池）。

---

## 六、 特效美术总监评审体系与参考图库（`.agents/skills/vfx-art-director/`）

为解决“程序几何味过重、缺乏参考对标、难以量化迭代外观”的痛点，项目已内置持久化工作区 Skill **`vfx-art-director`**：
- **评审闭环流程**：[`.agents/skills/vfx-art-director/SKILL.md`](../.agents/skills/vfx-art-director/SKILL.md)（参考锚定 → 检阅台实机取证 → 6 维 100 分评审 & 8 大一票否决 → 外科手术式 Shader/贴图/几何返工 → 达 `≥ 88` 分放行）
- **评分红线与 Three.js 反程序味配方**：[`.agents/skills/vfx-art-director/references/rubric.md`](../.agents/skills/vfx-art-director/references/rubric.md)（暗色水墨烟衬底、手绘噪声/星芒/溶解贴图、非对称多簇雕塑网格、2 帧打击星芒）
- **参考图寻源与商业游戏对标表**：[`.agents/skills/vfx-art-director/references/reference_sources.md`](../.agents/skills/vfx-art-director/references/reference_sources.md)（RealTimeVFX / ArtStation / Riot VFX Style Guide / B站国风拆解 / 单技能商业游戏对标 / 内置 AI 生成 `concepts/vfx_refs/` 四阶段关键帧参考板）

---

## 七、 Round 19–21 实机定稿闭环台账（2026-12-15 回写）

本轮已按 `vfx-art-director` 五步闭环完成全部高优先级外观痛点返工，所有新增/重绘资产均通过 `#0f172a` 暗底联系表逐项目视验收与双端生产构建门禁：

| 升级项 | 旧版评审痛点（Veto Flags） | 定稿升级方案与落地源码 | 验收结论 |
| :--- | :--- | :--- | :---: |
| **🐉 沧溟冰龙 / 南明炎龙** | `SILHOUETTE_BIGHEAD_FISH`：龙头过宽（`rx=0.92`）、身躯短粗（`10.6m / r=0.88`，6:1 胖头鱼）、大圆鱼鳞贴图连角牙糊成一体、龙爪单面片隐形 | [vfxSculptedModels.ts](../src/xianxia/render/vfxSculptedModels.ts) + [vfxRedesigned.ts](../src/xianxia/render/vfxRedesigned.ts) + `bake-vfx-v2.py`：重构瘦削方吻鳄首（`rx=0.16–0.44`、30° 咆哮张口含旋转龙珠）、分离独立霜玉/鎏金 4 叉鹿角与 8 枚獠牙、躯干拉长至 `16.8m`（20:1 蛇龙）、4 只 3D 实心立体龙爪 + 1-DC 绕身狂草寒流气带 + 全新 AI 细密尖鳞 PBR | **PASS（零 Veto）** |
| **⚔️ 全系仙剑（普攻 / 绕身 / 汉剑 / 巨剑）** | 英雄绕身剑仍为早期粗糙菱形片；普攻剑短肥；巨剑剑格塞圆球与糖葫芦环；旧剑贴图呈生硬金条纹 | [scene.ts](../src/xianxia/scene.ts) + [vfx.ts](../src/xianxia/render/vfx.ts) + [vfxSculptedModels.ts](../src/xianxia/render/vfxSculptedModels.ts)：12 把绕身剑升级单网格八面汉剑 PBR（省 75% DC）；拉长普攻剑至 `2.42m`、巨剑至 `7.4m`；删除圆球与圆环改雕八角饕餮护手座与双层龙翼；AI 重绘真实大马士革陨钢 + 云雷金丝 PBR | **PASS（零 Veto）** |
| **⚡ 剑气尾迹 & 连锁天雷电弧** | `createEnergyRibbonShaderMaterial` 仅用纯数学 `sin()` 条纹；旧版 `vfx_ribbon_packed` / `vfx_scorch_packed` 笔触细碎且含洋红串色 | [shaders.ts](../src/xianxia/render/shaders.ts) + [assets.ts](../src/xianxia/render/assets.ts) + [bake-vfx-v2.py](../scripts/bake-vfx-v2.py)：AI 重绘黑白高对比狂草水墨飞白气浪、崩石熔隙裂地、无缝高压锯齿天雷电弧（`vfx_lightning_arc.webp`），全量接入飞剑丝带与 `DynamicBeamPool` | **PASS（零 Veto）** |
| **🧊 剑域 / 冰潮 / 玄冰爆去原语化** | `NAKED_PRIMITIVE`：剑域 8 根光柱用 `CylinderGeometry` 且剑身漏开 `vertexColors`；冰潮与玄冰爆仍用裸 `ConeGeometry` 圆锥 | [vfx.ts](../src/xianxia/render/vfx.ts)：剑域 8 剑升级八面汉剑 PBR + 交叉狂草剑气光柱 + 墨底衬；冰潮与玄冰爆全部替换为非对称雕琢冰晶簇（`createCrystalClusterGeometry`）+ 暗渊寒雾底 + 2 帧冰白星芒 | **PASS（零 Veto）** |
| **🌄 画面亮度与七柱场景氛围** | 初版暗调重度叠乘（暗地板底图 + 压低天光 + S 曲线 + 三重黑暗角）导致整体偏黑发闷 | [atmosphere.ts](../src/xianxia/render/atmosphere.ts) + [scene.ts](../src/xianxia/scene.ts) + [engine.ts](../src/xianxia/engine.ts)：地板与远山贴图曲线提亮 + 六界明朗仙山金晖光照 + 体积天光/云岚/灯火/结界/灵尘/落叶 + 去除压暗 S 曲线与减薄三重暗角 | **PASS（双端通透）** |
