# 《万法归宗》可扩展架构与后续迭代指南（AI 友好版）

本项目已按 **「数据驱动（Data-Driven）+ 插件注册表（Registry）+ 事件总线（EventBus）+ 可插拔 AI 层」** 架构解耦，后续你自己或让 AI 迭代新技能、新灵塔、新元素反应、新 Boss 与真实大模型接口时，**无需魔改核心引擎代码**。

---

## 一、 模块分层总览

```text
src/xianxia/
├── core/
│   ├── types.ts          # 统一类型契约（SpellSpec / TowerSpec / CombatContext）
│   ├── eventBus.ts       # 解耦事件总线（斩妖、元素反应、破盾、落塔、突破）
│   ├── spellRegistry.ts  # 法术载体执行注册表（registerSpellCarrier）
│   └── codex.ts          # 《宗门藏经阁》持久存档（跨局保留 AI 自创神通）
├── content/              # 【90% 后续玩法拓展只需改这里！】
│   ├── elements.ts       # 五行 + 雷/虚空元数据与克制关系矩阵
│   ├── reactions.ts      # 元素化学反应表（碎冰、蒸汽融化、雷火超载、业火毒爆）
│   ├── spells.ts         # 内置基础法术数据表
│   ├── towers.ts         # 可部署 3D 阵法灵塔表（引雷塔、寒冰坛、剑冢碑）
│   ├── enemies.ts        # 敌怪原型、五行 Boss 与无尽波次表
│   └── upgrades.ts       # 境界突破肉鸽三选一强化池
├── ai/
│   └── spellProvider.ts  # 可插拔 AI 接口（LocalSemantic / RemoteLlm + 法力预算防崩阀）
├── scene.ts              # 超大 45° Low-Poly 3D 沙盘、山门、主角、灵塔与 Boss 建模
├── audio.ts              # 限流程序化仙侠打击感音效引擎
├── engine.ts             # 60FPS 3D 模拟与 600 小兵 InstancedMesh 合批主循环
└── ui.ts                 # 16:9 横屏 HUD、AI 创法台、藏经阁、IAA 变现模拟
```

---

## 二、 后续拓展 5 大高频操作（3 分钟上手）

### 1. 新增一种「内置法术」或「新 3D 技能形态」
* **复用现有形态（0 行引擎代码）**：在 `src/xianxia/content/spells.ts` 里新增一条 `SpellSpec` JSON 即可。
* **新增全新 3D 技能形态**（例如 `laser_beam` 全屏贯穿激光、`sword_domain` 地面八卦剑域）：
  1. 在 `core/types.ts` 的 `SpellCarrier` 联合类型中加一个名字；
  2. 在 `core/spellRegistry.ts` 调用 `registerSpellCarrier('laser_beam', (spec, level, ctx) => { ... })`，直接调用 `ctx` 暴露的标准战斗原语即可自动兼容内置法术与 AI 创法！

### 2. 新增一种「五行元素化学反应」
打开 `src/xianxia/content/reactions.ts`，往 `ELEMENTAL_REACTIONS` 数组追加 1 条数据即可生效（无需改伤害计算代码）：
```ts
{
  id: 'wood_water_bloom',
  name: '灵木绽放',
  icon: '🌸',
  existingStatus: 'frozen',
  triggerElements: ['wood'],
  damageMultiplier: 2.0,
  aoeRadius: 4.5,
  aoeDamageRatio: 0.8,
  knockback: 4.5,
  launchY: 3.0,
  colorHex: 0x4ade80,
  cssColor: '#4ade80',
  consumeStatus: true,
}
```

### 3. 新增一种「可部署 3D 阵法灵塔」
1. 在 `content/towers.ts` 的 `TOWER_CATALOG` 新增一条灵塔配置（如 `flame_furnace` 八卦炼妖炉）；
2. 在 `content/upgrades.ts` 新增对应的肉鸽解锁卡片；
3. 如需专属外观，在 `scene.ts` 的 `createTowerVisual()` 加一个分支即可。

### 4. 新增「新怪物 / 新五行 Boss / 特色波次」
* 打开 `content/enemies.ts`：
  * 往 `ENEMY_ARCHETYPES` 追加新小怪（体型、移速、血量、魔角色、权重）；
  * 往 `BOSS_CATALOG` 与 `BOSS_SEQUENCE` 追加新 Boss 即可自动加入无尽轮换！

### 5. 接入真实大模型（DeepSeek / Gemini / OpenAI / 微信云函数）
`src/xianxia/ai/spellProvider.ts` 已内置 `RemoteLlmSpellProvider`（带**相同口诀缓存** + **`enforceRealmBudget` 法力预算防崩安全阀** + **断网自动降级本地语义引擎**）。
只需在 `src/main.ts` 初始化时调用一行代码即可切换：
```ts
import { RemoteLlmSpellProvider, setSpellAiProvider } from './xianxia/ai/spellProvider';

setSpellAiProvider(
  new RemoteLlmSpellProvider('https://your-cloud-function-or-proxy/api/forge-spell')
);
```
> 强烈建议上线微信/抖音小游戏时，通过**自己的后端代理或微信云函数**转发大模型请求（保护 API Key，并对高频口诀做 Redis/数据库缓存，把单次 AI 成本压到几乎为 0）。

### 6. 订阅事件总线扩展外围系统（成就 / 排行榜 / 埋点）
直接通过 `engine.bus.on(...)` 监听 `enemy:killed`、`reaction:triggered`、`boss:shield_broken`、`tower:deployed`、`realm:breakthrough` 即可接入成就系统、每日任务或微信/抖音云端埋点，完全零侵入。
