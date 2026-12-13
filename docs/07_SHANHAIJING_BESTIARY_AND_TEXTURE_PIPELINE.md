# 《万法归宗》山海经妖录美术设计圣经与贴图自动化管线规格书

> **文档编号**：`DOC-07` · **适用版本**：`Round 15+`（承接 `DOC-00`–`DOC-06`）  
> **核心目标**：以《山海经》神异体系重塑 8 大战术小妖 + 9 尊大妖尊录（1-DrawCall 实例化图集 + 独立大妖精绘），并建立「AI 生成 → Python Pillow 自动抠图/去白边/256 色无损级量化/4×2 图集装箱 → WebGL 纹理锐化与抗接缝采样 → 微信小游戏 4 MB 主包分包演进」工业化贴图管线。

---

## 一、现状资源与贴图体积审计（Pre-Round 15 基线）

截至 Round 14 封板（`d714654`），`dist-minigame/` 总包体为 **`1,932.43 KB (1.89 MB / 47.18% of 4 MB 微信/抖音主包红线)`**，剩余主包安全预算 `2,163.57 KB`。其中 `public/assets/` 静态美术资源合计 **`440,502 B (430.18 KB)`**：

### 1.1 存量资产逐文件体积台账

| 目录 | 文件名 | 原始体积 | 占比 | 现状诊断与优化策略 |
|---|---|---:|---:|---|
| `sprites/` | `tower_thunder_pagoda.png` | `72,921 B` (`71.21 KB`) | 16.6% | 单塔精灵显著偏肥，经边缘裁切 + `FASTOCTREE` 256 色量化可降至 `~28–36 KB` |
| `sprites/` | `minions_atlas.png` | `57,996 B` (`56.64 KB`) | 13.2% | 现状为 `2×2`（4 怪）；Round 15 升级为 **`4×2` (`1024×512`) 8 怪图集**，单 DrawCall 渲染 600 怪，目标 `≤ 125 KB` |
| `sprites/` | `boss_flame_lord.png` | `44,498 B` (`43.46 KB`) | 10.1% | 火焰边沿半透明像素冗余，优化后目标 `~25–34 KB` |
| `sprites/` | `boss_ancient_treant.png` | `28,622 B` (`27.95 KB`) | 6.5% | 尺寸与压缩良好，统一 `384×384` 去毛边标准 |
| `sprites/` | `boss_iron_golem.png` | `28,373 B` (`27.71 KB`) | 6.4% | 同上 |
| `sprites/` | `boss_abyss_dragon.png` | `28,115 B` (`27.46 KB`) | 6.4% | 同上 |
| `sprites/` | `boss_sword_fiend.png` | `21,884 B` (`21.37 KB`) | 5.0% | 同上 |
| `sprites/` | `hero_sword_immortal.png` | `17,342 B` (`16.94 KB`) | 3.9% | 保持高锐度，禁止过度降色 |
| `icons/` | 8 张 UI 图标 (`.jpg`) | `140,351 B` (`137.06 KB`) | 31.9% | 13–24 KB/张，已近最优，保留 `public/assets/icons/` |
| **合计** | **16 个静态资产** | **`440,502 B` (`430.18 KB`)** | **100%** | **占 4 MB 主包 10.50%** |

### 1.2 存量渲染痛点诊断

1. **边缘白边 / 亮晕（Alpha Halo）**：AI 直出白底图若仅按硬阈值抠图，半透明抗锯齿过渡像素仍残留高亮度 RGB，在暗青石国潮庭院背景下产生明显“白色剪纸边”；必须引入**边界洪水填充（Border Flood-Fill）+ 边缘去色污染（Edge Decontamination）**。
2. **远景斜视模糊与色彩灰暗**：默认 Three.js 纹理若未显式声明 `SRGBColorSpace`、未开启 `generateMipmaps + LinearMipmapLinearFilter` 或未设置 `anisotropy`，在俯视 48°–52° 庭院镜头下精灵细节发糊、对比度偏灰。
3. **图集相邻格渗色（Mipmap Atlas Bleed）**：`InstancedMesh` 在高密度 600 怪缩放采样时，UV 若紧贴 `[0, 1]` 格边，mipmap 降采样会把相邻小怪像素混入边缘产生细线伪影；必须同时做 **格内 `14px` 物理安全留白 + 采样侧 `MINION_ATLAS_INSET = 0.008` UV 内缩**。

### 1.3 微信/抖音 4 MB 主包美术预算分配表

| 预算分区 | Round 14 实测 | Round 15 目标上限 | M2–M4 红线（含分包策略） |
|---|---:|---:|---|
| JS/CSS 代码包（`vendor-three` + `game-meta` + `index`） | `~1,490 KB` | `≤ 1,560 KB` | 主包代码 `≤ 1,650 KB` |
| 核心精灵与图标（主包常驻：主角/8 怪图集/灵塔/前 5 大妖/UI 图标） | `430 KB` | `~620 KB`（含 4 新大妖 + `4×2` 图集） | 主包美术 `≤ 750 KB` |
| **微信主包总计（`dist-minigame/`）** | **`1,932 KB` (47.2%)** | **`≤ 2,250 KB` (≤ 55%)** | **主包硬上限 `< 2,800 KB`（软红线 70%）/ `4,096 KB`（平台硬上限）** |
| 扩展美术分包（`subpkg_bosses` / `subpkg_bestiary`） | `0 KB` | 架构预留 | 第 7–30 章新大妖与皮肤全部按需异步加载（总包上限 20 MB） |

---

## 二、《山海经》妖魔与大妖世界观及美术设计圣经

### 2.1 统一国潮仙侠 HD-2D 视觉规范（600 怪同屏高可读性铁律）

- **色彩编码与元素直觉**：所有小妖与大妖严格遵循「五行主色 + 暗金描边 + 亮色发光弱点特征」三层配色——火焰（朱红/熔金）、寒冰（冰青/霜白）、雷霆（紫霄/电蓝）、木毒（翠玉/幽紫）、厚土（玄岩/青铜琥珀）、虚空（深靛/日蚀金）。
- **剪影可读性规则**：同屏 400–600 怪下单个小妖屏幕投影仅 `28–56 px`，因此**严禁细碎繁杂背景装饰**，必须以「夸张主轮廓 + 单一高辨识动态动作（俯冲/盘绕/扑跃/龟甲）」一眼区分威胁类型。
- **零文本、零边框、零投影**：精灵图严禁自带地面投影（由 3D 庭院统一承接阴影/脚底灵脉光圈），确保 `alphaTest: 0.14` 切边利落且无缝融入 288 格元素场域。

### 2.2 八大战术小妖（`4×2` 单 DrawCall `minions_atlas.png`）

`public/assets/sprites/minions_atlas.png` 统一为 **`1024×512`（4 列 × 2 行，每格 `256×256`，内边距 `14px`）**，全战场 8 种小妖严格共享 **1 个 `InstancedMesh` DrawCall**：

| 格位 (`Row, Col`) | 内部 ID | 山海经名号 | 典籍出处 | 五行 | 战术标签 (`behaviorTag`) | 核心机制与剪影识别特征 | 解锁节奏 |
|---|---|---|---|---|---|---|---|
| `(0, 0)` | `crimson_imp` | **朱厌火卒** *(原赤炎小妖)* | 《西山经》 | 🔥火 | 常规前排 | 矮壮赤焰猿卒，集群冲锋压阵，用于建立前期割草爽感 | 第一重 第 1 波起 |
| `(0, 1)` | `shadow_runner` | **魍魉影魅** *(原暗影疾鬼)* | 《山海经·大荒》 | 🌌虚 | 高速突袭 | 细长幽影利爪，高移速切入护山阵，迫使玩家拉枪或立冰坛减速 | 第一重 第 1 波起 |
| `(0, 2)` | `venom_crawler` | **蛊雕毒雏** *(原碧毒妖虫)* | 《南山经》 | 🌿木 | 毒雾牵制 | 伏地碧绿毒兽，受火/雷易引爆「业火毒爆」，奖励元素联动 | 第一重 第 2 波起 |
| `(0, 3)` | `crimson_brute` | **犀渠铁卒** *(原赤甲蛮魔)* | 《中山经》 | ⛰️土 | 重甲坦克 | 宽肩重甲高血蛮妖，承伤挡弹道，检验穿透与碎冰爆发 | 第一重 第 2 波起 |
| `(1, 0)` | **`bi_fang_spark`** | **毕方火雀** | 《西山经》 | 🔥火 | `ember_dive` | **单足朱青神鸟俯冲**：死后原地触发赤炎余烬自爆并点亮脚下火脉格（警告红圈提示玩家走位，亦可借其火脉触发剑过火海） | 第一重 第 3 波 / 第二重起 |
| `(1, 1)` | **`fei_yi_frost`** | **肥遗寒蛇** | 《北山经》 | 💧水 | `frost_mist` | **六足四翼寒渊冰蛇**：身周散发寒霜领域，靠近奇门灵塔时短暂拖慢灵塔攻速，鼓励优先清线或雷链导电反杀 | 第一重 第 4 波 / 第二重起 |
| `(1, 2)` | **`qiong_qi_raider`** | **穷奇雷翼** | 《海内北经》 | ⚡雷 | `thunder_blink` | **生翼紫电猛虎**：间隔触发紫霄雷闪突进一小段距离躲避直线弹道，最怕「追踪/回旋飞剑」与「乾坤折跃门」拦截 | 第二重起 / 第 4 波+ |
| `(1, 3)` | **`xuan_gui_shell`** | **旋龟岩甲** | 《南山经》 | ⛰️土 | `rock_shell` | **鹰首蛇尾符文岩龟**：自带 **45% 岩甲减伤**，一旦触发任意**元素化学反应**即当场崩解岩甲并陷入易伤，倒逼玩家构筑双元素因果 | 第二重起 / 第 3 波+ |

> **难度平滑护栏**：`pickWeightedArchetype(wave, stageIndex)` 确保第一重（青云山门）第 1–2 波仅出基础 4 怪，保持前 90 秒低认知负荷爽快割草；自第一重第 3 波与第二重秘境起逐批解锁 4 种《山海经》战术怪，使全 8 怪生态完整运转。

### 2.3 九尊山海大妖尊录（5 经典 + 4 全新《山海经》神话大妖）

所有大妖统一导出为 **`384×384` 透明 PNG**，血量跌破 50% 均触发狂暴二阶段重燃护盾与 4 红圈预警，并各自绑定专属 **隐藏破局彩蛋（首破图鉴领 `+💎15` 灵石）**：

| # | 内部 ID | 尊号与典籍出处 | 五行 | 弱点 (×300%) | 专属特性 (`trait`) | 战斗核心机制 | 隐藏破局彩蛋 (`BossSecretCounterId`) | 精灵文件 |
|---|---|---|---|---|---|---|---|---|
| 1 | `flame_lord` | **焚天炎魔** | 🔥火 | 💧水 | `flame_shield` | 烈焰厚盾 + 陨火红圈 | `flame_lord_ice_thunder`（冰雷极寒超导破盾） | `boss_flame_lord.png` |
| 2 | `ancient_treant` | **枯荣古树精** | 🌿木 | 🔥火 | `regen_wood` | 再生木盾 + 召唤毒潮 | `ancient_treant_fire_bloom`（焚烧灵丹断回血） | `boss_ancient_treant.png` |
| 3 | `iron_golem` | **玄铁镇山傀** | ⛰️土 | 🌿木 | `iron_armor` | 重岩壁垒 + 震地波 | `iron_golem_overload_shatter`（雷火/碎冰崩甲） | `boss_iron_golem.png` |
| 4 | `abyss_dragon` | **沧溟渊蛟** | 💧水 | ⚡雷 | `frost_tidal` | 极寒潮汐 + 冰牢 | `abyss_dragon_superconduct_surge`（冰道九霄导电） | `boss_abyss_dragon.png` |
| 5 | `sword_fiend` | **诛仙魔剑尊** | ⚔️金 | 🔥火 | `sword_barrage` | 魔剑齐射 + 冲锋斩 | `sword_fiend_double_perfect_dash`（双次极限反斩） | `boss_sword_fiend.png` |
| 6 | **`xiang_liu`** | **相柳 · 九首毒蛟** *(《海外北经》)* | 🌿木 | 🔥火 | **`venom_hydra`** | 九首喷吐大范围剧毒灵脉池，毒池持续腐蚀护山阵并滋生毒雏，须以烈焰焚净毒沼 | **`xiang_liu_yu_purge`**「🔥 大禹焚泽」：在其剧毒沼泽上连续引爆业火毒爆/烈焰反应，直削护盾并造成真实灼伤 | `boss_xiang_liu.png` |
| 7 | **`zhu_yin`** | **烛阴 · 衔烛昼夜神** *(《大荒北经》)* | 🌌虚 | ⚔️金 | **`day_night_shift`** | 闭目为瞑（减伤蓄能）、睁目为昼（全屏日蚀灼光），在昼夜交替瞬间护盾暴漏窗口极佳 | **`zhu_yin_eclipse_break`**「⚔️ 破晓斩瞑」：于烛阴昼夜切换蓄能窗以高阶飞剑/剑仙真身打断，瞬间震碎护盾 | `boss_zhu_yin.png` |
| 8 | **`tao_tie`** | **饕餮 · 吞天凶兽** *(《北山经》)* | ⛰️土 | 🌿木 | **`devour_vortex`** | 腹口开启青铜吞天漩涡，拉扯剑修并吞噬场中杂兵/灵气回盾，须靠毒爆/高爆发打断进食 | **`tao_tie_glutton_burst`**「💥 贪食爆腹」：于饕餮开启吞天吸力期间喂入高阶元素反应/雷火爆裂，令其腹中反噬重创 | `boss_tao_tie.png` |
| 9 | **`jiu_wei_hu`** | **九尾天狐 · 青丘妖圣** *(《南山经》)* | ⚡雷 | ⛰️土 | **`nine_tail_mirage`** | 跃迁幻化九尾青丘雷影并发射追踪妖狐灵珠，干扰单点锁定，最怕范围震爆与分光镜广域覆盖 | **`jiu_wei_mirage_pierce`**「🪞 照妖破幻」：借助奇门灵塔光栅或广域反应在狐影闪现后 3 秒内连续命中，直破青丘幻身 | `boss_jiu_wei_hu.png` |

### 2.4 六重秘境、通天剑塔、妖王试炼与天劫周赛轮换映射

| 关卡 / 玩法 | 中途大妖 (`midBossId`) | 守关大妖 (`finalBossId`) | 设计意图 |
|---|---|---|---|
| **第一重 · 青云山门** | `flame_lord`（焚天炎魔） | `flame_lord` / 教学弱水破盾 | 保留经典低门槛首关教学体验 |
| **第二重 · 赤焰熔谷** | `iron_golem`（玄铁镇山傀） | **`tao_tie`（饕餮 · 吞天凶兽）** | 青铜巨兽与熔岩地裂共振，强化破盾/走位逃离吸力 |
| **第三重 · 沧溟寒渊** | `abyss_dragon`（沧溟渊蛟） | **`jiu_wei_hu`（九尾天狐 · 青丘妖圣）** | 冰面导电遇上九尾雷狐，高频触发极寒超导奇观 |
| **第四重 · 碧瘴妖林** | `ancient_treant`（枯荣古树精） | **`xiang_liu`（相柳 · 九首毒蛟）** | 《山海经》毒沼母题全开，火系业火毒爆爽感拉满 |
| **第五重 · 古剑冢** | `sword_fiend`（诛仙魔剑尊） | **`tao_tie` / `sword_fiend`** | 剑意共振与高压斩杀校验 |
| **第六重 · 九霄天劫台** | **`jiu_wei_hu`（九尾天狐）** | **`zhu_yin`（烛阴 · 衔烛昼夜神）** | 终章神话压轴，昼夜轮转 + 天雷洗地终极史诗感 |
| **无尽试炼 / 通天剑塔 / 天劫周赛 / 妖王试炼** | 全 **9 尊大妖** 按 `BOSS_SEQUENCE` 顺序或周赛固定种子轮换 | — | 杜绝长线刷本审美疲劳，最大化 9 尊大妖复用价值 |

---

## 三、贴图自动化生产与 WebGL 渲染优化管线

```mermaid
flowchart LR
    A["1. image-generator 生图\n纯白 #FFFFFF / 品红 #FF00FF 平底\n无地面阴影/无文字/单角色3/4视角"] --> B["2. scripts/optimize-sprites.py\n边界洪水填充 + 距离软抠\n+ 边缘去白边色污染"]
    B --> C["3. 自动裁切居中 + 量化压缩\n大妖 384×384 (6% 留白)\n小妖 4×2 1024×512 (14px 格边距)\nFASTOCTREE 256色 RGBA PNG"]
    C --> D["4. WebGL texturePolish.ts\nSRGBColorSpace + Anisotropy(≤8)\nLinearMipmapLinearFilter\nUV 内缩 INSET=0.008 + alphaTest=0.14"]
```

### 3.1 AI 生图提示词规范（Chroma-Key Ready）

- **背景锁死**：明确要求 `pure solid flat white (#FFFFFF) studio background`（或纯品红 `#FF00FF` 对白毛/寒冰系角色更佳），严格声明 `NO ground shadow, NO pedestal, NO text, NO frame, NO watermark, centered full-body front-3/4 game sprite`。
- **风格锁死**：统一前缀 `Guochao Xianxia Shan Hai Jing HD-2D dark-gold cel-shaded game sprite, bold clean dark-ink outline, luminous elemental accents, crisp readable silhouette`。

### 3.2 Python Pillow 自动化脚本（`scripts/optimize-sprites.py`）

1. **边界洪水填充抠底（Border Flood-Fill）**：仅从图像四边外缘向内扩散识别背景色，**保护角色内部白色高光/眼白/冰晶不被误抠穿洞**。
2. **边缘去色污染（Edge Decontamination / De-fringing）**：对半透明边缘像素（`0 < alpha < 240`）沿邻近不透明实心像素反向修正 RGB，彻底消除暗色 3D 场景中的白色亮边。
3. **自动裁切与安全居中**：按 alpha 非零包围盒裁剪并按目标尺寸等比缩放：
   - **大妖精灵**：`384×384` 画布，四周保留 `6%` 安全边距（避免旋转/脉冲缩放裁切），使用 `Image.Quantize.FASTOCTREE` 256 色带透明通道量化 + `optimize=True`，单片稳定 **`22–42 KB`**。
   - **小妖 `4×2` 图集**：`1024×512`（每格 `256×256`，内缩 `14px` 留白），第 0 行保留并锐化现有 4 怪，第 1 行合入 4 新《山海经》小妖，整张图集控制 **`≤ 125 KB`**。
   - **存量精简**：对偏大的 `tower_thunder_pagoda.png`（原 `71.21 KB`）及旧大妖图同步走无损级边缘裁切与 256 色优化，为新资产腾出额外包体余量。

### 3.3 WebGL 纹理锐化与抗接缝采样（`src/xianxia/render/texturePolish.ts`）

- **`polishSpriteTexture(tex, renderer)`**：强制设置 `tex.colorSpace = THREE.SRGBColorSpace`、`tex.generateMipmaps = true`、`tex.minFilter = THREE.LinearMipmapLinearFilter`、`tex.magFilter = THREE.LinearFilter`、`tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())`，消除俯视缩小时的锯齿闪烁与色彩偏灰。
- **`polishEnvironmentTexture(tex, renderer)`**：为青云庭院地面/水墨远景纹理开启高各向异性过滤，拉升斜视角度清晰度。
- **`computeAtlasUvRect(col, row, cols = 4, rows = 2, inset = 0.008)`**：配合 `MINION_ATLAS_COLS = 4`、`MINION_ATLAS_ROWS = 2`、`MINION_ATLAS_INSET = 0.008` 与精灵材质 `alphaTest: 0.14`，彻底消灭 600 怪同屏渲染时的图集边缘细线渗色；且 UI 图鉴同步通过 `background-size: 400% 200%` + 精确百分比坐标渲染全部 8 只小妖。

---

## 四、长线 30 章美术分包与次世代格式路线图（M2 → M5）

当游戏从 6 重秘境扩展至 `DOC-02` 规划的 **30 章主线 + 赛季皮肤 + 更多山海异兽** 时，主包必须死守 **`< 2.4 MB`（绝不触碰 4.0 MB 红线）**：

| 阶段 | 美术规模 | 分包拆解结构（`game.json` `subpackages`） | 压缩与加载策略 |
|---|---|---|---|
| **M1（当前 · Round 15）** | 8 小妖图集 + 9 大妖 + 主角/灵塔 + 8 UI 图标 | 全部随主包下发（总包 `~2.15 MB / 52%`），首屏 0 二次等待 | 256 色 `FASTOCTREE` RGBA PNG + `14px` 格内边距 |
| **M2（15–20 章）** | +8 尊山海大妖 + 8 种进阶小妖（第二张 `4×2` 图集） | 拆分 **`subpkg_bosses`**（第 7–20 章大妖立绘）与 **`subpkg_bestiary`**（图鉴高清立绘），主包仅留 Ch.1–Ch.6 资产 | 进战 Loading 预加载对应章节分包（`< 300ms`），退局释放离屏 `Texture.dispose()` |
| **M3–M4（30 章 + 皮肤/灵兽高清立绘）** | 30+ 大妖、16+ 灵兽/幻化皮肤 | 拆分 **`subpkg_skins`** + **`subpkg_season`**，结合微信云开发 CDN 缓存（`wx.env.USER_DATA_PATH`） | 全量切换 **Lossy/Near-Lossless WebP**（同清晰度再降 **35%–45%** 体积），高端机评估 **BasisU / KTX2 GPU 压缩纹理**（显存占用降 75%，彻底杜绝百元机 OOM） |

---

*本文档与 `scripts/optimize-sprites.py`、`src/xianxia/render/texturePolish.ts`、`src/xianxia/content/enemies.ts` 及 `src/xianxia/content/encounters.ts` 保持强一致；后续每新增一尊《山海经》大妖或小妖图集，须同步更新本表与 `ITERATION_REVIEW.md` 包体台账。*
