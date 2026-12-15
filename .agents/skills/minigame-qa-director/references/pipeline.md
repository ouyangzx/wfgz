# 《万法归宗》四维联合质检执行手册与报告模板

## 一、联合质检输出 JSON 契约

每位专项 Agent（玩法 / 特效资产 / 性能包体 / 界面合规）必须返回统一结构，便于 `minigame-qa-director` 汇总排期：

```json
{
  "auditor": "gameplay-feel-auditor | vfx-art-director | perf-minigame-auditor | game-ui-ux-auditor",
  "round": 17,
  "score": 84,
  "verdict": "revise",
  "vetoFlags": [
    "EXAMPLE_VETO: 简要事实描述 + 文件与行号"
  ],
  "dimensionScores": {},
  "findings": [
    {
      "id": "GP-01",
      "priority": "P0 | P1 | P2",
      "file": "src/xianxia/...",
      "line": 123,
      "symptom": "可复现的现象或源码缺陷",
      "impact": "对玩家体验/性能/留存/合规的实际影响",
      "exactFix": "明确到函数/CSS/Shader层的最小回归安全改法",
      "verifyStep": "修复后的量化复测方法"
    }
  ]
}
```

---

## 二、标准无头实机冒烟脚本采集清单

每次使用 Playwright / Chromium 对 `dist/`（`npx vite preview --port 4179`）执行双端巡检时，必采以下指标：

1. **基础健康**：
   - `consoleErrors`（数组，目标 0）
   - `pageErrors`（数组，目标 0）
   - `failedRequests`（status >= 400，目标 0）
   - `brokenImages`（`img.complete && img.naturalWidth === 0`，目标 0）
2. **性能探针（`window.__XIANXIA_PERF__`）**：
   - `calls`（DrawCalls）、`triangles`、`geometries`、`textures`
   - `avgFrameMs`、`p99FrameMs`、`fps`
   - `vfxBudgetTier`（`L0-L3` 档位）
3. **爽感探针（`window.__XIANXIA_FEEL__`）**：
   - `computeFeelHealthScore()` 分数、等级、红黄告警项
4. **埋点探针（`window.__XIANXIA_BI__`）**：
   - 校验关键转化链路事件是否触发且无重复双发
5. **布局与纯中文门禁**：
   - `document.documentElement.scrollWidth <= window.innerWidth`
   - 所有打开弹窗的 `.modal-close` / `✕` 按钮满足 `rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth`
   - 可见文本正则扫描（忽略调试隐藏节点）：禁止玩家可见原始英文缩写 `\b(Lv\.?|Boss|CD|HP|XP|DPS|MP|ms|FPS|RewardedVideoAd)\b`

---

## 三、修复顺序与防回归原则

1. **先 P0 后 P1，最后挑高 ROI 的 P2**；
2. **严禁破坏已建立的 Round 5–16 红线**（如 `spatialGrid`、`elementalField` 1 DrawCall、`instancedPools`、零 GC 热路径、`iaa_only` 锁死）；
3. **每次改动后必须增量复检受影响维度 + 全量构建门禁**；
4. **台账留痕**：在 `ITERATION_REVIEW.md` 末尾新增 `## 十二、Round N ...` 记录 Before → After 对比数据与实测结论。
