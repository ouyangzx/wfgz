---
name: minigame-qa-director
description: >-
  Master QA Director & Release Gate Orchestrator for 《万法归宗》 (WeChat/Douyin 3D Guochao Xianxia Mini-Game).
  Activate whenever the user wants a comprehensive quality audit, pre-release inspection, multi-dimensional
  improvement round (gameplay, VFX/assets, performance, UI/compliance), or regression verification.
---

# 《万法归宗》小游戏总控质检官 (`minigame-qa-director`)

> **职责**：统筹 **玩法爽感 (`gameplay-feel-auditor`) × 特效资产 (`vfx-art-director`) × 性能包体 (`perf-minigame-auditor`) × 界面合规 (`game-ui-ux-auditor`)** 四路专项审计，把关每一次迭代从“能跑”升级到“商业微信/抖音小游戏上线水准”。

---

## 核心工作流（5 步闭环）

详见 [references/pipeline.md](./references/pipeline.md)。每次全量质检必须严格走完以下 5 步：

### Step 1 · 构建、类型与包体静态门禁（Fast Fail）
在派发子审计前，先运行基础构建探针，拿到确定性基线数据：
1. `npx tsc --noEmit`（要求 **0 报错**）；
2. `npm run build:minigame`（检查 Vite 0 告警 + `dist-minigame/` 主包体积 vs **2.80 MB 软红线 / 4.00 MB 硬上限** + `subpackages/vfx_pbr/` 分包大小）；
3. 检查 `public/assets/sprites/`、`public/assets/vfx/` 体积与静态资源引用合法性。

### Step 2 · 四路并行专项审计（4-Way Parallel Audit）
使用 `invoke_subagent`（`research` 或 `self` 角色）并行拉起 4 位专项评审官，**各自按对应 Skill 的 `SKILL.md` + `rubric.md` 输出结构化 JSON 评审单**：
1. **玩法/心流审计官** → 遵循 `.agents/skills/gameplay-feel-auditor/SKILL.md`
2. **特效/资产美术总监** → 遵循 `.agents/skills/vfx-art-director/SKILL.md`
3. **性能/包体工程师** → 遵循 `.agents/skills/perf-minigame-auditor/SKILL.md`
4. **界面/双端/合规审计官** → 遵循 `.agents/skills/game-ui-ux-auditor/SKILL.md`

### Step 3 · 无头真机双端实测取证（Runtime Probe）
启动本地预览服（`npx vite preview --port 4179` 或开发服），使用 Playwright / 无头 Chromium 或 `chrome-devtools` 采集三类现场证据：
- **横屏 `1280×720`**：主界面、核心战斗 30–60 秒、升级/分支弹窗、Boss 战、全商道标签页、`📊` 性能与爽点诊断面板、AI 悟道台、图鉴、结算页；
- **竖屏 `390×844`**：触控单手布局、`scrollWidth === innerWidth`、HUD 零碰撞、所有弹窗 `✕` 按钮在视口内可点击；
- **特效检阅台 `/vfx-preview.html`**：关键技能 45° 实机视角取证。
- 必采运行时探针：`window.__XIANXIA_PERF__`、`window.__XIANXIA_FEEL__.computeFeelHealthScore()`、`window.__XIANXIA_BI__`、console errors / pageerrors / HTTP 404 / broken `<img>` / 玩家可见英文缩写扫描。

### Step 4 · 统一缺陷分级与靶向修复（P0 → P1 → P2）
将四路报告与实机取证合并为唯一缺陷总表，按优先级严格推进：
- **P0（阻断/上线即死）**：崩溃、软锁、4MB 超限、显存泄漏、内购合规破坏、核心模式不可通关 → **必须 100% 清零**；
- **P1（体验/数值/布局/视觉重伤）**：特效程序味 Veto、竖屏溢屏/遮挡、副本刷次漏洞、Boss 融化/卡死、P99 超 16.6ms、英文缩写泄露 → **本轮清零**；
- **P2（锦上添花/长线打磨）**：微交互手感、音画细节、冗余代码清理、次要资产瘦身 → 按时间预算落地或沉淀为下一轮待办。

### Step 5 · 复检过线 + 台账沉淀 + 图谱刷新
1. 复跑 `npx tsc --noEmit` 与 `npm run build:minigame`；
2. 对所有 P0/P1 修复点执行无头双端复测，确认 **4 维度全部 ≥ 88 分且 `vetoFlags` 为空**；
3. 按既有格式将本轮实测数据（Before → After）追加写入 `ITERATION_REVIEW.md`；
4. 刷新本地 GraphFlow 代码知识图谱索引，确保下轮上下文准确。

---

## 放行门禁标准（Release Gate）

仅当以下 **6 项全部通过** 时，总控才可签发 `"PASS"`：
- [ ] `tsc --noEmit` 0 报错、`vite build` 0 资源/分包警告；
- [ ] `dist-minigame/` 主包严格 `< 4.00 MB`（建议 `< 2.80 MB` 软红线）；
- [ ] 横屏 `1280×720`、竖屏 `390×844`、`/vfx-preview.html` 全程 `0 console error / 0 pageerror / 0 HTTP 404 / 0 破图`；
- [ ] 玩家可见 DOM 文案 `0` 原始英文缩写残留（`Lv/Boss/CD/HP/XP/ms/FPS` 除外调试专页若不面向玩家，常规 HUD 与弹窗必须纯中文）；
- [ ] 商业化严格锁定 `MONETIZATION_MODE = 'iaa_only'`（0 内购入口、0 假充值诱导）；
- [ ] 四大专项 Agent 全部 `score >= 88` 且 `vetoFlags.length === 0`。
