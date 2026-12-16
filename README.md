# 《万法归宗》— 3D 国潮修仙割草 × 288 格灵脉因果 × 9:16 站桩镇山塔防

> **当前版本**：`v0.19.0`（路线 A 站桩镇山 + 9:16 原生零 DOM 小游戏 + Wave 1 全量 AI 视觉资产 + 7 柱清朗氛围引擎 + 东方苍龙/八面汉剑/电弧飞白贴图 v2 全量封板）  
> **技术栈**：TypeScript 5 · Three.js `0.187` WebGL2 · 零 GC 288 格七行灵脉因果 2.0 · 单 DC 实例化特效池 · 微信/抖音 9:16 零 DOM 原生 Canvas UI 与分包管线

---

## 核心特色

1. **路线 A「站桩镇山」单手策略割草**：仙尊镇守青云八卦高台，统一「⛩️ 护山气血」单血条与经验全局磁吸；单手即可点击夺取战场奇遇、锁定 3D 金色集火准星、长按拖拽 3D 灵塔虚影定点落阵，配合「⚡ 剑意破招」与 6 秒金色法相大招，极度适配 9:16 竖屏单手畅玩。
2. **288 格零 GC 七行灵脉因果 × 万法参悟台 BD**：冰/火/雷/毒/金/木/土/虚空实时写入 GPU 双层场域，飞剑淬火、冰面全图导电、三轨 7 大反应、丹田周天回路与 12 套残卷秘传 BD 自由构筑。
3. **商业级国潮 3D 渲染与 AI 烘焙 PBR 视觉**：7 柱 GPU 动态氛围（六界清朗金晖、体积天光、山崖云岚、摇曳宫灯火舌、六边形护山结界、境界灵尘与飘零落叶）、AI 重绘细密冰玉苍龙（20:1 修长蛇躯 + 霜玉鹿角 + 立体龙爪）、大马士革陨钢八面汉剑/太古巨剑、狂草水墨飞白与高压锯齿天雷电弧。
4. **微信/抖音 9:16 零 DOM 原生小游戏底座（纯 IAA 合规）**：全 Canvas 零 DOM 渲染 + `ui_core_atlas.webp` 9-Slice 国潮界面与楷体金箔书法 Logo；实测主包 **`1.94 MB <= 2.00 MB` 快开目标**（`vfx_pbr` `1.68 MB` / `meta_art` `0.39 MB`），内置 12 规则 Pure-IAA 合规扫描。

---

## 快速启动、校验与构建

```bash
# 本地开发预览：
#   Web 完整版：        http://localhost:5173/
#   9:16 原生小程序预览：http://localhost:5173/minigame-preview.html
#   3D 特效检阅台：      http://localhost:5173/vfx-preview.html
npm run dev

# 数值闭环仿真（30 章全量 & v1.0 前 10 章精简档）
npm run sim:balance
npm run sim:balance:v1

# TypeScript 类型检查 + Web 生产构建
npm run build

# 一键打包 itch.io HTML5 上传包 (dist-itch/wanfa-guizong-html5.zip)
npm run build:itch

# 生成微信 / 抖音 9:16 零 DOM 原生小游戏工程目录 (dist-minigame/) + Pure-IAA 合规扫描
npm run build:minigame
```

---

## 项目核心文档导航（Single Source of Truth）

| 文档 | 定位与内容 |
|---|---|
| [`knowledge/README.md`](./knowledge/README.md) | **本地分模块知识库（10 册 · v0.19.0 同步）**：8 大实机系统代码真理源 + `05` 特效组合与定稿台账 + `09` 37 项修仙文化技能圣经 |
| [`vfx-preview.html`](./vfx-preview.html) | **青冥铸法阁 3D 特效检阅台**：苍龙/神剑/合道/雷弧新旧对比与 7×5×5×5 组合实验室（零字节进小游戏包） |
| [`minigame-preview.html`](./minigame-preview.html) | **9:16 微信/抖音零 DOM 原生小游戏预览页**：1:1 联调闪屏、大厅、战斗 HUD、拖拽放塔与全部弹窗 |
| [`ITERATION_REVIEW.md`](./ITERATION_REVIEW.md) | 历次迭代性能、包体与质量门禁实测台账（已更新至 Round 19–21） |
| [`docs/00_COMMERCIAL_MASTER_PLAN.md`](./docs/00_COMMERCIAL_MASTER_PLAN.md) | 商业化战略总纲、爆款对标矩阵、核心护城河与顶层决策 |
| [`docs/01_VERSION_ROADMAP.md`](./docs/01_VERSION_ROADMAP.md) | 全生命周期统一版本路线图（M0 → M5）与 Go/No-Go 数据门禁 |
| [`docs/02_META_AND_MONETIZATION_SPEC.md`](./docs/02_META_AND_MONETIZATION_SPEC.md) | 5-Tab 大厅、六大局外养成、30 章卡点与双轨经济 |
| [`docs/03_MINIGAME_ENGINEERING_AND_LAUNCH.md`](./docs/03_MINIGAME_ENGINEERING_AND_LAUNCH.md) | 微信/抖音真机去 DOM 化、竖屏单手、云后端防作弊、版号合规与 BI 埋点 |
| [`docs/04_SKILL_EVOLUTION_AND_CAUSALITY.md`](./docs/04_SKILL_EVOLUTION_AND_CAUSALITY.md) | 技能四层晋升、双法合体超武、AI 三向炼化与七行灵脉因果图路线图 |
| [`docs/05_VFX_PERF_CAUSALITY_AND_MYRIAD_SWORD.md`](./docs/05_VFX_PERF_CAUSALITY_AND_MYRIAD_SWORD.md) | 特效性能优化、自动降级护航阀、多跳因果 2.0 与「万剑归宗」追踪剑流派规格 |
| [`docs/06_STAGE_ADDICTION_EXPLORATION_TELEMETRY.md`](./docs/06_STAGE_ADDICTION_EXPLORATION_TELEMETRY.md) | 关卡上瘾机制、探索奇遇与战斗爽感数据埋点规范 |
| [`docs/08_LAUNCH_QA_AND_COPYRIGHT_GUIDE.md`](./docs/08_LAUNCH_QA_AND_COPYRIGHT_GUIDE.md) | 微信/抖音真机排雷清单、零成本漏斗部署与免费软著提报手册 |
| [`docs/09_ITCHIO_SUBMISSION_GUIDE.md`](./docs/09_ITCHIO_SUBMISSION_GUIDE.md) | itch.io 零成本上架提交资料、双语详情文案、封面素材与一键打包指南 |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | 代码模块分层与数据驱动拓展指南 |
