---
id: kb-06-ai-forge-and-ugc
title: 06 · AI 悟道创法台、UGC 风控与宗门藏经阁模块
module: ai-forge-codex
sources:
  - src/xianxia/ai/spellProvider.ts
  - src/xianxia/ai/secretMantras.ts
  - src/xianxia/ai/ugcGuard.ts
  - src/xianxia/core/codex.ts
version: 0.12.5
tags: [ai-forge, secret-mantras, ugc, safety, pity, cache, codex, soul-core]
---

# 06 · AI 悟道创法台、UGC 风控与宗门藏经阁模块

> 返回总索引：[[README]] · 关联模块：[[02_skills_and_evolution]] · [[08_meta_commercial_ui_platform]]

---

## 一、 双模 AI 创法引擎（`ai/spellProvider.ts`, 840 L）

- **Provider 抽象（`SpellAiProvider`）**：
  - **`LocalSemanticSpellProvider`**（当前默认激活，0ms 本地确定性编译）：根据中文修仙口诀解析主/副元素、10 大载体、4 种弹道、修饰器与因果触发器，通过 FNV-1a 种子兜底保证至少生成 2 条触发器 + 2 条修饰器。
  - **`RemoteLlmSpellProvider(endpoint)`**：对接微信云函数 / 后端大模型代理，携带相同口诀缓存、强制 `enforceRealmBudget()` 防崩阀与断网自动降级到本地语义引擎。
- **5 大品阶序列（`SPELL_RANK_ORDER`）**：`玄阶上品 → 地阶极品 → 天阶神通 → 鸿蒙仙法 → 创世大道`。
- **5 条内置推荐口诀（`PRESET_MANTRAS`）**：八卦剑域+尸爆引雷、冰龙游走+冲刺联动、黑洞吞噬+终结环爆、回旋烈焰分裂剑雨、五指山处决拍扁。

### 法力预算防崩护栏（`enforceRealmBudget`）
无论本地或远端大模型返回何种 JSON，统一被钳制在合法战斗预算内：
- `baseDamage ∈ [28, round(140 * (1 + (realmLevel - 1) * 0.28) * (isGenesis ? 1.25 : 1))]`
- `baseCooldown ∈ [deploy_turret ? 4.0 : isGenesis ? 1.2 : 1.35, 8.0]`
- `baseRadius ∈ [2.6, isGenesis ? 9.6 : 8.8]`、`baseCount ∈ [1, isGenesis ? 20 : 18]`、`pierce ∈ [1, 10]`
- `triggers.length ≤ (isGenesis || devourCount > 0 ? 4 : 3)`

### 三向炼化闭环（解决“再创法浪费前期投入”痛点）
当第 5 槽已有自创神通时，再次悟道提供 3 条出口：
1. **改换本命（`replace_keep_level`）**：替换第 5 槽并 100% 保留当前槽位等级；
2. **吞噬升阶（`devour_ascend` → `devourForgeSpell`）**：吞噬新口诀，品阶 +1（最高至`创世大道`）、继承 1 条新触发器与修饰器（上限 4）、伤害 ×1.18、冷却 ×0.94、范围 ×1.06、穿透 +1，且槽位直接 `level + 1`；
3. **炼化魂核（`infuse_core` → `extractSoulCore`）**：将新口诀提炼为专属附魔魂核镶嵌至 1–4 号基础核心槽，赋予该基础技能副元素转换 + 1 条核心触发词条 + 按品阶 `+10%/14%/18%/22%/28%` 伤害加成。

---

## 二、 UGC 安全风控、三级缓存与 10/50 保底（`ai/ugcGuard.ts`, 359 L）

- **输入风控（`sanitizeMantraInput`）**：截断至 80 字，剥离零宽字符与标点后检测 5 条敏感词正则 + 3 条越狱/改数值正则（如 `99999`、`秒杀全图`、`0冷却`），违规返回温和修仙话术 `UGC_FRIENDLY_BLOCK_MSG`。
- **输出审查（`sanitizeSpellOutput`）**：截断法术名 `≤ 8 字`、评语 `≤ 32 字`，分享海报与藏经阁入库前再次清洗。
- **L1 / L2 / L3 缓存防成本爆炸 & Round 13 防投毒加固**：
  - `L1`：5 条预设口诀、16 条移动端一键灵感骰子（`INSPIRATION_DICE_MANTRAS`）与 **30 条隐世真言彩蛋库**；
  - `L2`：`MantraSkeletonCache`（21 个语义词根桶 + 境界档位 + 强制元素/载体键，LRU 容量 `128`）。**Round 13 修复保底投毒**：L2 仅存保底前基线（品阶封顶 `地阶极品`），命中缓存时重新摇保底前品阶再叠加 10/50 保底；远程降级本地时透传 `suppressAnalytics: true` 防重复 BI；
  - `L3`：新口诀直出编译。
- **10/50 硬保底（`wanfa_ai_forge_pity_v1`）**：每 10 次悟道必出 ≥`天阶神通`；每 50 次必出`鸿蒙仙法`（Boss 借法临时体验传 `skipPity: true` 不消耗保底计数）。

---

## 三、 《宗门藏经阁》跨局持久存档与升星（`core/codex.ts`, 495 L）

- **存储键**：`xianxia_spell_codex_v1`（神通列表，上限 `MAX_CODEX_SPELLS = 24`）+ `xianxia_spell_codex_meta_v2`（`pinnedId` 本命锁定、`starFragments` 悟道残页）。
- **编号与保护**：每本神通生成 FNV 哈希唯一编号 `天字第XXXX号`；本命锁定神通免疫 LRU 淘汰且开局自带。
- **1–5★ 升星与分解**：
  - 升星消耗 `CODEX_STAR_UP_COSTS = [3, 6, 10, 16]`（可通过残页或献祭闲置神通原子升星）；
  - 单本神通星级倍率：`1 + (star - 1) * 0.14`；3★/4★/5★ 解锁额外 `12% / 20% / 30%` 施法回响概率；
  - 全局收藏图鉴加成（0-GC 缓存）：`collectionDamageBonus = min(0.24, totalStars * 0.008)`。

---

## 四、 30 条隐世真言彩蛋库（`ai/secretMantras.ts`, 787 L · Round 12 已实装）

玩家在 AI 悟道台输入命中任意子串（去标点空白后 `length >= 2`）即触发炫彩通告、**必出 5★ 高阶神通**（`13` 条鸿蒙仙法 `1.38×` + `17` 条天阶神通 `1.24×`），并自动收录至图鉴「✨ 奇遇彩蛋」领取 **`+15 灵石`**（`feelTelemetry` 按局去重计数）：
- **23 条仙侠典故真言**：`太白剑来诀`（剑来）、`诛仙四剑阵`（诛仙四剑）、`乘风御剑诀`（御剑乘风）、`霜寒十四剑`（一剑霜寒十四州）、`太白青莲剑`（青莲剑歌）、`万剑归宗录`（万剑归宗）、`神剑御雷真`（九天玄刹/神剑御雷）、`九天雷动诀`（五雷正法/雷动九天）、`太上敕雷符`（急急如律令）、`佛怒业火莲`（佛怒火莲）、`焚天河东怒`（三十年河东）、`如来镇魔掌`（如来神掌）、`玄黄五指岳`（五指山）、`六脉流光剑`（六脉神剑）、`乾坤归墟涡`（乾坤大挪移/斗转星移）、`沧溟冻天潮`（千里冰封）、`青帝万藤诀`（青帝长生/万藤缚妖）、`幽冥蚀骨阵`（厄难毒体/五毒神掌）、`鸿蒙吞天涡`（吞天魔功）、`奇门镇妖坛`（八阵图/奇门遁甲）、`朱雀离火旋`（朱雀焚天）、`潜龙沧溟诀`（潜龙出水/冰龙出海）、`太虚陨星坠`（星河倒悬/摘星拿月）。
- **7 条打工人热梗真言（抖音短视频吸量引擎）**：`画饼镇山印`（老板画大饼）、`摸鱼踏水龙`（带薪摸鱼）、`加班业火剑`（周末加班/996福报）、`早会紫霄雷`（周一早会/早八怨气）、`聚宝金光塔`（升职加薪/一夜暴富）、`死线剑域阵`（死线冲刺/需求又改）、`玄冰续命潮`（冰美式/早C晚A）。
- **与文化特效底座的 1:1 映射**：全部 30 条隐世真言与 10 套总监认证文化母题底盘的精确绑定见 [[09_xianxia_culture_and_skill_vfx_codex]] 第八章。
- **v2.0 前瞻演进（`DOC-04`）**：`CausalBlueprintAST`（12 原子因果节点编译器）+ 12 位 Base36 玉简种子码（`WF-XXXX-XXXX` 微信群一键抄作业）+ 藏经阁双神通杂交炼丹炉。
