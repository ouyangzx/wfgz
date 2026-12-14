# 《万法归宗》— 3D 国潮修仙割草 × 288 格灵脉因果 × 悟道创法塔防

> **当前版本**：`v0.16.0`（Round 16 国潮重塑特效全量接入主战斗、七行灵脉场 2.0、丹田周天因果回路与《山海经》八妖九尊大妖封板）  
> **技术栈**：TypeScript 5 · Three.js WebGL · 零 GC 288 格灵脉因果 2.0 · 单 DC 实例化特效池 · 微信/抖音小游戏平台适配层

---

## 核心特色

1. **288 格零 GC 五行灵脉场域**：冰、火、雷、毒实时写入 GPU 场域贴图，飞剑过火附魔、冰面全图导电、多米诺尸爆与三塔光栅构成高可读性连锁清屏体验。
2. **悟道台自创神通**：将修仙口诀编译为 3D 实体形态 + 弹道轨迹 + 多重因果触发器，支持本地安全风控、词根缓存与 10/50 鸿蒙保底。
3. **从弱到强 5 波秘境节奏**：青云山门 / 赤焰熔谷 / 九幽剑冢三重秘境 + 无尽渡劫模式、太极剑心蓄力大招、Lv.3 互斥分道与禁忌誓约。
4. **纯 TS 商业化与小游戏底座**：纯 `iaa_only` / `hybrid_iap` 双轨开关、10 大激励点位日上限管理、标准漏斗 BI 埋点、洞府闭关挂机、灵气与灵脉道纹（5 合 1 质变词条）。

---

## 快速启动与构建

```bash
# 本地开发预览
npm run dev

# 类型检查 + 生产构建
npm run build

# 生成微信 / 抖音小游戏工程目录 (dist-minigame/)
npm run build:minigame
```

---

## 项目核心文档导航（Single Source of Truth）

| 文档 | 定位与内容 |
|---|---|
| [`knowledge/README.md`](./knowledge/README.md) | **本地分模块知识库（10 册 · Round 13 同步）**：8 大实机系统知识 + `05` 特效组合规范 + `09` 37 项修仙文化技能与总监评审创意圣经（含 30 真言映射） |
| [`vfx-preview.html`](./vfx-preview.html) | **青冥铸法阁 3D 特效检阅台**：新旧特效对比、Lv.1/3/5 演示、7×5×5×5 组合特征实验室（`npm run dev` 访问 `/vfx-preview.html`） |
| [`docs/00_COMMERCIAL_MASTER_PLAN.md`](./docs/00_COMMERCIAL_MASTER_PLAN.md) | 商业化战略总纲、爆款对标矩阵、核心护城河与顶层决策 |
| [`docs/01_VERSION_ROADMAP.md`](./docs/01_VERSION_ROADMAP.md) | 全生命周期统一版本路线图（M0 → M5）与 Go/No-Go 数据门禁 |
| [`docs/02_META_AND_MONETIZATION_SPEC.md`](./docs/02_META_AND_MONETIZATION_SPEC.md) | 5-Tab 大厅、六大局外养成（法宝/道纹/神通/灵兽/闭关）、30 章卡点与双轨经济 |
| [`docs/03_MINIGAME_ENGINEERING_AND_LAUNCH.md`](./docs/03_MINIGAME_ENGINEERING_AND_LAUNCH.md) | 微信/抖音真机去 DOM 化、竖屏单手、云后端防作弊、版号合规与 BI 埋点 |
| [`docs/04_SKILL_EVOLUTION_AND_CAUSALITY.md`](./docs/04_SKILL_EVOLUTION_AND_CAUSALITY.md) | 技能四层晋升、双法合体超武、AI 三向炼化与七行灵脉因果图路线图 |
| [`docs/05_VFX_PERF_CAUSALITY_AND_MYRIAD_SWORD.md`](./docs/05_VFX_PERF_CAUSALITY_AND_MYRIAD_SWORD.md) | 特效性能优化、自动降级护航阀、多跳因果 2.0 与「万剑归宗」追踪剑流派规格 |
| [`docs/06_STAGE_ADDICTION_EXPLORATION_TELEMETRY.md`](./docs/06_STAGE_ADDICTION_EXPLORATION_TELEMETRY.md) | 关卡上瘾机制、探索奇遇与战斗爽感数据埋点规范 |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | 代码模块分层与数据驱动拓展指南 |
| [`ITERATION_REVIEW.md`](./ITERATION_REVIEW.md) | 历次迭代性能实测台账（DrawCalls / 帧耗 / 首包体积） |
| [`docs/archive/LEGACY_TIDYPACK_DESIGN.md`](./docs/archive/LEGACY_TIDYPACK_DESIGN.md) | 已归档的早期旧原型策划文档（仅历史参考） |
