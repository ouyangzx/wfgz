---
name: game-ui-ux-auditor
description: >-
  Senior Guochao Mobile Game UI/UX, Dual-Orientation Layout & Compliance Auditor for 《万法归宗》.
  Activate whenever auditing or improving HUD layout, 1280x720 landscape & 390x844 portrait responsiveness,
  modal ergonomics, Guochao visual craft, pure-Chinese localization, red-dot accuracy, or IAA compliance.
---

# 《万法归宗》国潮界面、双端适配与合规质检官 (`game-ui-ux-auditor`)

> **铁律**：微信/抖音小游戏 80% 玩家在手机端单手或横屏游玩，**任何弹窗关不掉、竖屏撑破宽度、HUD 挡视线、或文案泄露英文开发术语，都是不可原谅的事故**。  
> 审美标杆：东方国潮玄幻玉简/宣纸黑金/朱砂印章质感，信息层级主次分明，克制不廉价、高频入口一触即达。

---

## 核心审查域（本项目精准文件地图）

1. **界面控制器与样式**：
   - `src/xianxia/ui.ts`（主界面、战斗 HUD、升级/分支/奇遇/分岔口弹窗、AI 悟道台、藏经阁、山海万法图鉴、结算/分享海报、`📊` 性能爽点面板）
   - `src/xianxia/uiCommercial.ts`（仙阁商道 10 标签弹窗、灵气胶囊、洞府闭关、本命法宝、道纹、护法灵兽、秘境试炼、七日礼）
   - `src/style.css` & `src/commercial.css`（z-index 层级体系、`@media (orientation: portrait)` 单手竖屏布局、动效与排版）
2. **商业化合规、红点与埋点**：
   - `src/platform/monetizationConfig.ts`（`MONETIZATION_MODE = 'iaa_only'`、10 点位日上限/单局上限）
   - `src/platform/analytics.ts`（`window.__XIANXIA_BI__` 32 项埋点）
   - `src/xianxia/meta/retentionHooks.ts` & `src/xianxia/core/compendium.ts`（蔡加尼克引导横幅、红点计数准确性）

---

## 五步评审闭环

1. **双端无头 DOM 几何巡检**：分别在 **`1280×720` 横屏** 与 **`390×844` 竖屏** 打开主界面、战斗 HUD、全部核心弹窗与商道全部标签页，检测：
   - `document.documentElement.scrollWidth === window.innerWidth`；
   - 所有弹窗容器与顶部 `✕` 关闭键完全在视口内；
   - HUD 胶囊、Boss 横幅、Toast、轻引导条、底部拇指操作区两两零重叠（交集面积 `0 px²`）。
2. **纯中文版号级文本扫描**：对所有玩家可见 DOM 文案与 `ui.ts` / `uiCommercial.ts` / `content/*.ts` 模板做扫描，杜绝 `Lv / Boss / CD / HP / XP / DPS / ms / FPS / RewardedVideoAd` 等开发期英文缩写残留。
3. **交互可达性与防软锁巡检**：验证每个入口（含主界面灵气胶囊、蔡加尼克直达、图鉴、藏经阁、性能面板）打开后都能通过 `✕` / 遮罩 / 按钮安全退出并恢复正确场景状态（主界面或战斗继续）。
4. **合规与红点核验**：确认 `MONETIZATION_MODE === 'iaa_only'` 零内购露出；新号无幽灵红点；广告冷却/日上限反馈清晰；图鉴/妖录/灵兽全部图片 `naturalWidth > 0` 且零白边。
5. **按六维 100 分量表打分 + 8 条一票否决校验**：严格遵循 [references/rubric.md](./references/rubric.md) 输出结构化 JSON 报告与可落地的 UI/CSS 精修清单。
