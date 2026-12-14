# 《万法归宗》技能特效参考寻源指南（去哪里找顶级参考 + 怎么喂给评审 Agent）

> 一切好特效都始于 **精准对标参考（Reference-Driven VFX）**。不要空想“我要更酷炫”，而是通过以下 **4 条高信噪比寻源渠道** 拿到具体关键帧、动态节奏与色板拆解，再交给 `vfx-art-director` 对照迭代。

---

## 渠道一：本项目本地已有的视觉圣经（先对齐内部画风！）

在你去外网翻图之前，仓库 `concepts/` 目录已有 4 张极高质量的统一风格视觉锚点，评审 Agent 默认以它们为基准：

| 本地参考文件 | 对齐核心维度 | 最值得直接照抄的特效细节 |
| :--- | :--- | :--- |
| [`concepts/19_微缩3_高俯视2.5D暗黑仙侠海量割草风.jpg`](../../../../concepts/19_微缩3_高俯视2.5D暗黑仙侠海量割草风.jpg) | **45° 高俯视实机主基调** | ① 金红火龙卷的**有机丝带缠绕与无圆柱感**；② 冰龙的**半透明流体寒雾龙息**；③ 主角脚下**锐利发光金剑环**；④ 命中瞬间的**高对比白金十字星芒** |
| [`concepts/14_画风B_水墨写意朱砂黑金风.jpg`](../../../../concepts/14_画风B_水墨写意朱砂黑金风.jpg) | **东方水墨黑金高级感** | ① 御剑与火焰背后的**浓墨飞白暗部衬底**；② 黑白八卦太极阵的**极高明度反差**；③ 极细白芯锯齿天雷与地面墨溅 |
| [`concepts/16_画风D_暗黑玄幻史诗渡劫风.jpg`](../../../../concepts/16_画风D_暗黑玄幻史诗渡劫风.jpg) | **史诗渡劫雷火与接地交互** | ① 暗紫乌云劈下的**分叉紫霄白芯劫雷**；② 地面**炽热熔岩裂纹接触锚点**；③ 陨星拖尾的**火球+浓烟渐变** |
| [`concepts/11_修仙横屏割草塔防_战场视觉.jpg`](../../../../concepts/11_修仙横屏割草塔防_战场视觉.jpg) | **青云宗门青金剑意色板** | 青玉剑光拖尾、冰龙撞击火魔护盾时的**碎冰棱晶迸裂**、紫电横穿怪潮的清晰度 |

> **存放规范**：为你挑选或生成的单技能参考图新建并存入 **`concepts/vfx_refs/`**（如 `concepts/vfx_refs/vortex_furnace_ref.png`），评审 Agent 会自动读取对应图片与 `vfx-preview.html` 实机截图并排对比打分！

---

## 渠道二：全球 & 国内顶级游戏特效参考网站（精准检索词）

### 1. 全球实时特效权威社区（看拆解、贴图、节点与节奏）
- **RealTimeVFX（https://realtimevfx.com）**：全球游戏特效师第一社区。直接逛 **References 板块** 和 **Sketchbooks**，里面有按游戏归类的 GIF/视频参考合集（含 *Diablo IV*、*League of Legends*、*Hades*、风格化魔法拆解）。
- **ArtStation（https://www.artstation.com）**：
  - 必搜英文关键词：`Stylized VFX`、`Game VFX breakdown`、`Xianxia VFX`、`Chinese style VFX`、`Top down ARPG VFX`、`Sword slash VFX`、`Black hole VFX`。
  - **怎么看才有效**：不要只看成片！专门点开带 **`Texture Breakdown / Mesh / Wireframe / Timing`** 的作品，直接看大神是怎么用 2–3 个弯扭简单网格 + 1 张无缝噪声溶解贴图做出电影级丝带火焰的！
- **Riot Games《League of Legends VFX Style Guide》**（全网搜 `League of Legends VFX Style Guide PDF`）：MOBA / 俯视角实时特效行业圣经，重点看其中的 **Value Range（明度金字塔）、Shape Language（形状语言）、Gameplay Clarity（边界清晰度）与 Timing 曲线**。
- **ShaderToy（https://www.shadertoy.com）**：搜 `black hole accretion`、`stylized fire`、`lightning bolt`、`magic circle`、`voronoi ice`，直接拿经过验证的 GLSL 数学原型移植到 `src/xianxia/render/shaders.ts`。

### 2. 国内国风 / 仙侠特效拆解宝库（看东方气韵与文化符号）
- **Bilibili（B站）**：搜索以下高含金量词条，大量腾讯/网易/米哈游一线特效师会放逐帧拆解：
  - `国风仙侠 游戏特效 拆解` / `王者荣耀 皮肤特效 拆解`（强烈推荐看**李白·凤求凰/碎月剑心、敖隐、海月、司空震、周瑜**的俯视清晰度与国风层次！）
  - `永劫无间 特效 拆解` / `黑神话 悟空 特效 拆解` / `原神 技能特效 逐帧`
  - `Unity Shader 风格化 火焰 刀光 冰晶 溶解`（直接对应我们 WebGL / Three.js 的实现手法）
- **魔法效应（https://www.vfxskill.com）**：国内垂直游戏特效技术社区，专注国风/仙侠特效材质、溶解与节奏讨论。
- **花瓣网 / Pinterest / PureRef**：用 PureRef 建一面本地情绪板，按 **「蓄力 / 弹道 / 命中星芒 / 地面裂纹 / 消散余烬」** 5 栏贴图，随时截图拖给评审 Agent！

---

## 渠道三：《万法归宗》逐技能商业对标映射表（直接照着抄作业！）

| 本项目技能 / 合道 | 最佳商业游戏对标参考 | 重点学习这 3 个视觉细节 |
| :--- | :--- | :--- |
| **⚔️ 青云剑诀 / 万剑归宗 (`sword_myriad`)** | 《王者荣耀》李白·凤求凰/碎月剑心 · 《原神》芙宁娜/刻晴 · 《永劫无间》顾清寒 | ① 背后半圆悬剑阵的**轻重疏密与错峰发射节奏**；② 飞剑极细白金核心+水墨青金拉丝拖尾；③ 命中瞬间 2 帧锐利**4角十字星芒** |
| **🪃 旋风剑轮 (`sword_tempest`)** | 《黑神话：悟空》火轮/风火轮 · 《英雄联盟》希维尔/劫手里剑 | 极速自转的**暗墨外圈+白炽刀锋内环**、折返瞬间的爆发音爆环、火焰附魔后的拉长火星尾 |
| **🌋 太古炎炉 / 红莲业火 (`vortex_furnace`)** | 《黑神话：悟空》红孩儿三昧真火 · 《暗黑4》陨石火海 · 《王者荣耀》周瑜赤莲之焰 | ① **暗红焦烟底+卷曲书法火舌**而非亮橙圆柱；② 红莲花瓣的**不规则火焰边缘侵蚀**；③ 坍缩瞬间的向心黑红吸扯再爆金焰 |
| **🐉 沧溟冰龙 / 玄冰陨笋 (`ice_dragon` / `ice_meteor`)** | 《王者荣耀》敖隐（水墨青白龙）· 《永劫无间》顾清寒冰柱 · 《原神》神里绫华 | ① 龙身由**流体水墨雾带+半透明棱晶鳞脊**构成（避免串珠感）；② 冰笋必须是**不对称斜切多晶簇+底部深渊暗冰裂纹** |
| **🌩️ 九霄天雷柱 / 超导电 (`thunder_pillar` / `thunder_grid`)** | 《原神》雷电将军 · 《流放之路2》风暴天雷 · 《王者荣耀》司空震 | ① 高空**深墨紫乌云层**压暗背景；② 雷芯极细纯白锯齿+柔紫电晕（绝不画粗圆筒！）；③ 落地抓地支雷与焦黑电痕 |
| **🌀 虚空黑洞 / 星炎超新星 (`black_hole`)** | 《崩坏：星穹铁道》瓦尔特/黄泉 · 《王者荣耀》海月/东皇 · 电影《星际穿越》 | ① 中心绝对纯黑球体+极薄 razor 锐边白环（绝不被 Bloom 吃掉！）；② **暗紫撕裂星尘涡旋**；③ 吞火时外环拉丝金红日冕 |
| **⛰️ 五指镇压 / 天降陨星 (`meteor_slam`)** | 《暗黑4》陨石术 · 《王者荣耀》墨子/女娲镇压 · 《黑神话》金箍棒重砸 | 暗黑玄武岩块+深红熔岩缝+浓黑烟尾+落地瞬间**放射裂地焦坑与碎石弹跳** |
| **✨ 四大合道超武 (`fusions`)** | 《Hades 2》双重祝福 · 《暗黑4》终极暗金联动 | 明确区分**主元素载体 + 副元素叠加层**（例如极导天狱不要画发白玻璃罩，改为**深寒地脉六星冰阵+暗渊冰晶簇+细锐高压白紫电弧拉丝**！） |

---

## 渠道四：用内置 AI 绘图自产「单技能 4 阶段关键帧参考板」（最快闭环！）

如果你不想花半天到处找图，可以直接让主 Agent 调用内置 `image-generator`（Nano Banana），按以下标准模板为每个要返工的技能生成 **专属 4 阶段概念参考图** 并存入 `concepts/vfx_refs/<skillId>_ref.png`：

> **标准参考板提示词骨架**：
> `45-degree top-down isometric game VFX concept sheet for a dark Xianxia ARPG on weathered dark emerald-slate temple stone tiles (matching Diablo IV + Black Myth Wukong + Chinese ink-and-gold Guochao aesthetics). 4-panel horizontal progression for "<技能名>": [1. Anticipation / Charge], [2. Cast / Travel Silhouette], [3. High-contrast Impact with sharp 4-point starburst & debris], [4. Organic ink-smoke & ember dissipation]. Dark moody shadows, rich dark ink/smoke underlay, crisp razor-thin white-hot core, zero plastic glow, zero UI text.`

生成后：
1. 你先看参考板，点头确认“对，我就要这种感觉！”（不满意 10 秒换一版，比盲写 3 小时 Shader 省 10 倍时间！）；
2. 一旦参考板确认，就把参考板交给 **`vfx-art-director` 评审 Agent**，它会拿着你的参考板对照 `vfx-preview.html` 实机截屏逐项揪出差距并驱动 Shader/贴图/几何多轮返工，直到实机无限逼近参考板！
