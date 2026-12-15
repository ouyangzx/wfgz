---
name: gameplay-feel-auditor
description: >-
  Senior Action-Roguelike, Tower-Defense & Game-Feel QA Auditor for 《万法归宗》.
  Activate whenever reviewing or improving core combat loop, skill synergy, roguelike upgrades,
  elemental reactions, boss pacing, dungeon modes, AI spell forging, or 18-metric feel telemetry.
---

# 《万法归宗》玩法深度、打击感与系统闭环质检官 (`gameplay-feel-auditor`)

> **铁律**：割草小游戏最怕「前 30 秒无爽点、中期无构筑取舍、Boss 不是秒融就是刮痧、多副本互相串状态或可白嫖软锁」。  
> 你的评审必须同时结合 **源码机制审计 + 18 项心流诊断 SDK (`window.__XIANXIA_FEEL__`) + 实机对局表现**。

---

## 核心审查域（本项目精准文件地图）

1. **核心战斗与打击感**：
   - `src/xianxia/engine.ts`（战斗循环、闪避极限反斩、太极剑心 `Q` 大招、受击反馈、波次刷怪、跨局状态重置）
   - `src/xianxia/audio.ts`（七元素差异化打击音、Boss 咆哮、频控防炸耳）
   - `src/xianxia/core/feelTelemetry.ts`（18 项心流指标：TTFD、3 秒击杀峰值、Boss 博弈时长、奇遇参与率、险胜/惜败漏斗）
2. **构筑深度与五行因果 2.0**：
   - `src/xianxia/content/{spells,upgrades,fusions,reactions,swordArchetype,towers,encounters,enemies}.ts`
   - `src/xianxia/core/{elementalField,elementalGauge,causalScheduler,dantianCircuit,spellRegistry}.ts`
   - 核验：Lv.3 大道分歧互斥、禁忌誓约双刃剑收益、5 大合体超武、7 大元素反应（含青木灵丹）、5 条五行相生链路、4 套丹田周天回路、4 种奇门灵塔联动。
3. **秘境试炼、AI 悟道与长线经济**：
   - `src/xianxia/meta/{dungeons,artifacts,beasts,runes,staminaPatrol,progression,retentionHooks}.ts`
   - `src/xianxia/core/{sectMeta,codex,compendium,seedCodec}.ts`
   - `src/xianxia/ai/{spellProvider,secretMantras,ugcGuard}.ts`

---

## 五步评审闭环

1. **读取心流与状态契约**：检查 `feelTelemetry.ts`、`engine.ts` 入口/退出/重开路径及 `dungeons.ts` 全部 4 种试炼（主线/矿洞/剑塔/妖王/周赛）状态切换。
2. **数值与机制走查**：检查伤害公式、暴击/破盾权重（70% 元素量 + 30% 伤害）、升级卡池去重/保底/互斥、AI 创法 `enforceRealmBudget` 预算防崩与 UGC 拦截不扣次。
3. **实机体验采样**：在浏览器运行 1 局战斗（含手动与 `autoPilot` 智能托管），读取 `window.__XIANXIA_FEEL__.computeFeelHealthScore()`，检视红/黄项诊断。
4. **按六维 100 分量表打分 + 8 条一票否决校验**：严格遵循 [references/rubric.md](./references/rubric.md) 输出结构化 JSON 报告。
5. **输出最小高杠杆改动**：优先修 P0 软锁/状态泄漏/经济漏洞，再用高感知「Game Feel + 构筑正反馈」改造拉高前 60 秒留存与中后期爽感。
