---
id: kb-06-ai-forge-and-ugc
title: 06 · 万法参悟台、残卷线索 BD 体系与宗门藏经阁模块
module: dao-pavilion-codex
sources:
  - src/xianxia/dao/daoRecipes.ts
  - src/xianxia/dao/daoBalance.ts
  - src/xianxia/dao/daoEngine.ts
  - src/xianxia/uiDaoPavilion.ts
  - src/styles/dao-pavilion.css
  - src/xianxia/core/codex.ts
  - src/xianxia/core/seedCodec.ts
  - src/xianxia/ai/spellProvider.ts
  - src/xianxia/ai/ugcGuard.ts
version: 0.13.0
tags: [dao-pavilion, bd-recipes, clue-exploration, dps-budget, codex, seed-codec, soul-core, pity]
---

# 06 · 万法参悟台、残卷线索 BD 体系与宗门藏经阁模块

> 返回总索引：[[README]] · 关联模块：[[02_skills_and_evolution]] · [[08_meta_commercial_ui_platform]] · [[09_xianxia_culture_and_skill_vfx_codex]]

---

## 一、 架构转型：从“黑盒自由文本 AI 创法”升级为「残卷探索 × 三槽 BD 参悟体系」

为彻底解决自由文本搓招的预期落差、跨载体 DPS 失衡（30×）、跨局伤害膨胀（15×）与微信/抖音 UGC 风控风险，系统已模块化重构为独立的 `src/xianxia/dao/` 领域层 + `src/xianxia/uiDaoPavilion.ts` 独立 UI 控制器 + `src/styles/dao-pavilion.css` 独立样式（同时为 `ui.ts` 瘦身 **547 行**）：

1. **三槽道韵印记装配（`dao/daoRecipes.ts`）**：
   - **壹 · 9 大法相印（`DAO_FORM_SEALS`）**：`剑域阵` / `天剑雨` / `真龙相` / `寒潮浪` / `青铜丹炉` / `紫霄雷柱` / `奇门灵塔` / `翻天镇印` / `浑天归墟`；
   - **贰 · 7 大灵脉印（`DAO_ELEMENT_SEALS`）**：`金 / 水 / 火 / 雷 / 土 / 木 / 虚空`（大妖登场时自动高亮克制弱点灵根）；
   - **叁 · 6 大真意印（`DAO_INTENT_SEALS`）**：`剑域增幅` / `回旋分裂` / `身法借法` / `破盾处决` / `连环尸爆` / `聚怪坍缩`。
2. **实时冷热「共鸣罗盘」（`evaluateDaoResonance`）**：
   - 选印阶段 0 消耗实时提示 `0/3 平缓 · 1/3 微弱灵机 · 2/3 道韵激荡（提示微调哪一槽）· 3/3 天地异象（破封秘传绝学）`，既保留解谜探索惊喜又 0 盲猜挫败。
3. **两层确定性输出（`dao/daoEngine.ts` · `compileDaoAssembly`）**：
   - **Tier 1 · 12 门首期精雕秘传绝学（`DAO_RECIPES`，天阶 / 鸿蒙）**：每门绑定唯一 `(法相, 灵脉, 真意)` 三元组、专属 3D PBR 资产、专属残卷诗意线索与 **专属 Lv.3 二选一不可逆演化分道（`customBranches`）**；
   - **Tier 2 · 宗门正统神通**：未命中隐藏秘卷的任意合法三印组合，自动生成 100% 确定性、全元素染色、严格过 DPS 守恒器的宗门正统神通，永不空车；
   - **临阵借法升级（`getBossCounterDaoSpell`）**：大妖破盾借法按钮直接借出对应弱点元素的首期精雕秘传绝学。

### 首期 12 门精雕秘传绝学矩阵
| 编号 | 绝学名称 | 品阶 | 配方（法相 × 灵脉 × 真意） | 副脉 | 局内 Lv.3 双分道 |
| :-: | :--- | :---: | :--- | :---: | :--- |
| 1 | **太白诛仙剑域** *(入门残卷)* | 鸿蒙 | `剑域阵 × 庚金 × 剑域增幅` | 紫雷 | 诛仙剑海回响 / 紫霄镇域天雷 |
| 2 | **玄黄五岳翻天印** *(入门残卷)* | 鸿蒙 | `翻天镇印 × 戊土 × 破盾处决` | 离火 | 碎冰镇岳绝杀 / 五岳连镇崩山 |
| 3 | **太古红莲业火炉** | 鸿蒙 | `青铜丹炉 × 离火 × 连环尸爆` | 戊土 | 红莲业火坍缩 / 双炉焚剑护阵 |
| 4 | **沧溟双龙破盾潮** | 鸿蒙 | `真龙相 × 沧水 × 身法借法` | 紫雷 | 沧溟冰海长龙 / 龙吟破盾玄笋 |
| 5 | **九霄紫霄天雷柱** | 鸿蒙 | `紫霄雷柱 × 紫雷 × 破盾处决` | 沧水 | 太虚灭魔劫柱 / 全图感电雷海 |
| 6 | **浑天星渊归墟仪** | 鸿蒙 | `浑天归墟 × 归墟 × 聚怪坍缩` | 紫雷 | 吞火星炎超新星 / 星渊十二紫雷环 |
| 7 | **青莲回旋剑雨** | 天阶 | `天剑雨 × 庚金 × 回旋分裂` | 离火 | 焚空回旋剑潮 / 青莲破空巨刃 |
| 8 | **玄霜极寒海啸** | 天阶 | `寒潮浪 × 沧水 × 破盾处决` | 庚金 | 折返怒涛寒潮 / 碎星玄冰断浪 |
| 9 | **南明焚世炎龙** | 天阶 | `真龙相 × 离火 × 回旋分裂` | 庚金 | 熔岩赤龙吞天 / 龙鳞裂刃炎剑 |
| 10 | **神霄雷暴奇门塔** | 天阶 | `奇门灵塔 × 紫雷 × 剑域增幅` | 庚金 | 双塔齐落成阵 / 雷塔引劫天矛 |
| 11 | **青帝万藤毒炎阵** | 天阶 | `青铜丹炉 × 乙木 × 连环尸爆` | 离火 | 万毒森罗蔓延 / 薪火毒爆灭根 |
| 12 | **无极归墟剑陨** | 天阶 | `翻天镇印 × 归墟 × 聚怪坍缩` | 庚金 | 奇点引力星陨 / 归墟裂空剑幕 |

---

## 二、 伤害闭环：Lv.1 基准 DPS 预算守恒器（`dao/daoBalance.ts`）

- **彻底剥离局内 `realmLevel` 烘焙（`SPELL_BUDGET_VERSION = 2`）**：所有藏经阁与参悟神通统一存储 **Lv.1 标准基准伤害**，局内成长 100% 由 `scaledDamage(spec, slotLevel, heroLevel)` + 藏经阁星级 + 吞噬层数实时缩放，彻底消除“10 级搓招带入 1 级新局 15× 秒全图”问题；
- **跨载体 DPS 预算守恒（`balanceSpellDpsBudget`）**：按品阶设定 Lv.1 基准目标秒伤池（玄阶 `62` / 地阶 `70` / 天阶 `80` / 鸿蒙 `92` / 创世 `108`），除以各载体期望有效命中数 `estimateEffectiveHitsPerCast()` 与词条触发权重，反算合法 `baseDamage`；
- **老存档幂等迁移（`normalizeSpellToLv1Budget`）**：`codex.ts` 加载与保存、双神通杂交、以及 `seedCodec.ts` 解码时自动无损迁移老存档，保留星级、编号、本命锁定与战绩铭文。

---

## 三、 战斗逻辑、特效染色与精确 DPS 归因闭环（`spellRegistry.ts` + `engine.ts`）

1. **全载体词条 & 触发器通吃**：
   - `vortex` 修饰器：命中时施加向心牵引聚怪脉冲（含陨石落地前引力收束）；
   - `shatter` 修饰器：赋予 `+18%` 暴击率、对冻结/脆弱目标 `+30%` 伤、对 Boss 护盾 `1.35×` 破盾倍率与金色十字碎甲刀光；
   - `on_hit_split`：扩展至全部 10 种载体（区域与雷链带 `0.22–0.42s` 内置冷却防雪崩），分裂**副元素**追踪灵刃；
   - `on_crit_lightning`：脱离原 `if (fieldRx)` 限制，真实暴击、元素反应与 Boss 命中均可触发九霄落雷（`0.24–0.30s` 全局 ICD）；
   - `on_expire_nova`：补全陨石、寒潮与破空巨剑，统一射出**副元素**剑环；
   - `boomerang` 弹道：`sword_rain` 插地齐爆后倒拔飞剑回旋切割，`frost_wave` 推至远端后倒卷回涌；
   - `deploy_turret`：自创/秘传灵塔完整继承 `damage / element / secondaryElement / triggers / modifiers / rangeMult`。
2. **四层零新增 DC 视觉闭环**：
   - 彻底清除 `ice_dragon`、`meteor`、`frost_wave`、`vortex` 的硬编码水/土/火色脉，全线按 `ae.element` + `primaryHex` + `secondaryHex` 染色并涂抹对应元素地脉；
   - `spawnDaoRankSignature`：秘传神通起手在脚下投射**副元素道家法阵**，鸿蒙/创世品阶叠加双环星爆（复用 `InstancedCastSealPool` + `ShockwavePool`，0 额外 DrawCall）。
3. **精确 DPS 归因与战绩铭文**：
   - `Projectile / ActiveAreaEffect / CorpseBomb / ActiveTower` 全链路透传 `sourceKey` 并经 `withDamageSource()` 记账，第 5 槽秘传神通及其派生尸爆/分裂/环爆/灵塔 100% 精准计入 `custom` 槽；
   - 胜利/战败结算调用 `spellCodex.recordBattleStats()`，将单局最高伤害铭刻于藏经阁卡牌。

---

## 四、 残卷线索掉落、三向炼化与玉简 BD 生态

- **线索存储（`daoClueStore` · `wanfa_dao_clues_v1`）**：开局自带 2 份入门残卷（《太白诛仙剑域》《玄黄五岳翻天印》）；局内唤醒上古剑碑、解封魔碑、沐浴灵泉、引动雷桩、探索黄金财宝裂隙、斩杀大妖或触发 10/50 鸿蒙保底时自动拓印未持有残卷；
- **三向炼化闭环与商业化承接**：保留每局免费开炉次数（含宗门天赋 `bonusFreeForges`）与 `ai_forge_spell` 激励广告位、10/50 鸿蒙保底炉、改换本命（留等级）/ 吞噬升阶（晋升创世大道）/ 炼化魂核（镶嵌 1~4 号基础槽），以及藏经阁双神通杂交与 `WF-XXXX-XXXX-XXXX` 12 位玉简 BD 码一键复制/导入；
- **长线演化方式**：后续每个大版本只需向 `DAO_RECIPES` 新增修仙文化道统（如 [[09_xianxia_culture_and_skill_vfx_codex]] 规划的符箓/万魂幡/建木/分光镜/青铜日晷/折跃门）及对应 3D 载体资产即可平滑扩展。
