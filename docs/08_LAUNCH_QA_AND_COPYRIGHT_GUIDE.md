# 《万法归宗》真机排雷、零成本漏斗部署与免费软著提报手册

> **目标**：严格在 **¥2,000 现金 / 8 周 / 个人无版号** 约束下，跑通「真机无闪退 → 陌生人实测漏斗 → 对接中小 IAA 发行测游 + 免费软著排队」闭环。

---

## 一、本轮真机代码审计已直接修复的 5 项高风险雷

| 编号 | 风险级别 | 位置 | 原始隐患 | 本轮已落地修复 |
|---|---|---|---|---|
| **R1** | **P0 启动白屏** | [`src/platform/wxAdapter.ts`](../src/platform/wxAdapter.ts) | 严格模式下对 `GameGlobal.window.innerWidth / devicePixelRatio` 直接赋值，在只读 getter 基础库会开机第 1 行抛 `TypeError` 白屏；部分宿主 `Image.onload` 与 `addEventListener` 互相覆盖 | 改用 `safeSetGlobalProp()` 防只读报错；升级 `patchNativeImage()` 兼容 `addEventListener` 与原型 `onload`，且 [`uiAtlasLoader.ts`](../src/xianxia/ui/uiAtlasLoader.ts) 统一优先 `addEventListener` |
| **R2** | **P0 第 1–5 章大妖立绘 404** | [`src/xianxia/ui/uiAtlasLoader.ts`](../src/xianxia/ui/uiAtlasLoader.ts) | `MAIN_PKG_BOSS_IDS` 遗漏 `ancient_treant`（第 1/2/5 章 Boss）与 `iron_golem`（第 3/4 章 Boss），导致真机去 `subpackages/meta_art/` 加载不存在的文件 | 校准为 `['flame_lord', 'ancient_treant', 'iron_golem']`，与 [`scripts/build-minigame.mjs`](../scripts/build-minigame.mjs) 主包/分包切分 100% 对齐 |
| **R3** | **P0 提审驳回 / iOS 音频死锁** | [`src/xianxia/audio.ts`](../src/xianxia/audio.ts) + [`src/platform/minigame.ts`](../src/platform/minigame.ts) | 缺少 `onHide` 挂起音频，且播放微信/抖音激励视频期间战斗音效未自动静音（微信小游戏提审硬拒项） | `audio.ts` 补齐 `onHide` 自动 `suspend()`；`minigame.ts` 新增 `onAdPlaybackStateChange`，拉起激励视频自动静音挂起，关闭后自动恢复 |
| **R4** | **P1 广告回调泄漏 / 占位符无告警** | [`src/platform/minigame.ts`](../src/platform/minigame.ts) | 每次看广告重复调用 `createRewardedVideoAd`；占位 `adunit-wx-*` ID 真机报错时静默失败难以定位 | 按 `adUnitId` 单例缓存复用；新增 `ad_error` BI 埋点上报微信/抖音真实 `errCode` 并在占位 ID 触发时输出清晰控制台提示 |
| **R5** | **P1 分包耗时 & 陌生人漏斗盲区** | [`src/main-minigame.ts`](../src/main-minigame.ts) + [`src/platform/analytics.ts`](../src/platform/analytics.ts) | 分包静默加载未记耗时；Web 陌生人试玩数据仅存本地内存无法回收留存 | 补齐 `res_load_start/done`、`subpackage_load`、`webgl_unsupported`；新增持久化匿名 `playerId`、`dayOffset` 次留标记、1/3/5/10 分钟存活心跳与零成本远程批量上报 |

---

## 二、微信 / 抖音开发者工具真机排雷核查清单（Day 1–3 必做，¥0）

### 2.1 导入与构建命令
```bash
# 生成 9:16 零 DOM 原生包（主包 <= 2MB，纯 IAA 12 规则自动扫描）
npm run build:minigame
```
- **微信开发者工具**：选择「导入项目」→ 目录指向 `dist-minigame/` → AppID 先点「**测试号**」（无需软著即可手机扫码真机预览）→ 调试基础库选 **3.5.0 及以上**（支持 WebGL2）。
- **抖音开发者工具**：导入 `dist-minigame/`（自带 `project.tt.json`），同样可先用测试号真机扫码预览。

### 2.2 Gate 0.5 WebGL2 最小冒烟（先验引擎，再验全量）
若首次真机遇到黑屏/闪退，打开 `dist-minigame/game.js`，取消注释第 3 行：
```js
globalThis.__WANFA_SMOKE_TEST__ = true;
```
- [ ] **通过标准**：手机屏幕稳定旋转 120 块写着「万法通行」的方块，控制台输出 `[Gate 0.5 PASS] Three r187 WebGL2 OK | FPS>=55 | DC=1`。确认通过后重新注释回正常启动。

### 2.3 全流程真机必勾 12 项（建议准备 1 台 iOS + 1 台 2~3 年前千元安卓机）
- [ ] **冷启耗时**：扫码进游戏到首帧可操作画面 ≤ **4 秒**（4G/WiFi 各测一次），控制台出现 `subpackage_load` 且 `vfx_pbr` 与 `meta_art` 均为 `ok: true`。
- [ ] **视觉无黑块**：飞剑、冰龙、青石板地面、第 1 章大妖（炎魔/古树王）立绘与预警横幅均清晰加载、无纯黑方块或白边。
- [ ] **胶囊区与刘海避让**：竖屏顶栏信息不与右上角微信「··· / ◯」胶囊重叠，底部按钮不压 iOS Home Indicator 黑条。
- [ ] **单手触控全通路**：单指点选奇遇/集火大妖、长按拖拽灵塔落子、点击三选一/分支进化/道印创法按钮无偏移、无双触卡死。
- [ ] **第 1 局 5 波完播帧率**：低端安卓机开启默认 `medium` 画质，第 4–5 波大怪海帧率 ≥ **30 FPS**（若发热降频切 `eco` 档稳 ≥ 40 FPS），全程无闪退/OOM。
- [ ] **退后台 / 接电话恢复**：战斗中切回微信聊天再切回游戏，3D 画面立刻恢复且不黑屏、不自动在弹窗背后继续扣血、音效正常恢复不卡死。
- [ ] **弱网与广告占位提示**：点击任意激励视频按钮，未填真实广告位 ID 时控制台明确打印 `[WanfaAds] ... placeholder adUnitId` 且游戏不卡死锁死按钮（`adInFlight` 正常释放）。
- [ ] **纯 IAA 合规自查**：全界面搜索/目检确认 0 个内购/充值/付费字样、0 个未翻译英文缩写、隐私协议弹窗可正常关闭。
- [ ] **本地漏斗读数核验**：在真机 vConsole 执行 `globalThis.__XIANXIA_BI__.exportFunnelSnapshot()`，确认 `firstFrameMs`、`subpackagesLoaded`、`reachedMilestonesSec`、`stagesStarted` 全部有真实数字。

---

## 三、零成本陌生人试玩链 & 实时漏斗看板部署指南（¥0，15 分钟）

### 第 1 步：部署免费漏斗接收器（Cloudflare Workers Free Tier）
```bash
cd scripts/telemetry-worker
npx wrangler login
npx wrangler kv namespace create FUNNEL_KV
# 将终端返回的 id 填进 scripts/telemetry-worker/wrangler.toml 并把 ADMIN_KEY 改成自己的密码
npx wrangler deploy
```
部署完成后获得免费 HTTPS 端点：`https://wanfa-telemetry.<你的子域>.workers.dev/collect`。

### 第 2 步：构建带远程漏斗的 Web 试玩包并免费部署到 Cloudflare Pages
```bash
# PowerShell 中注入你的免费接收端点并构建 Web 生产包（总包体仅 ~4.8MB）
$env:VITE_TELEMETRY_ENDPOINT="https://wanfa-telemetry.<你的子域>.workers.dev/collect"
npm run build
```
- 登录 Cloudflare Dashboard → **Workers & Pages** → 创建 Pages 项目 → 直接拖入本地 `dist/` 目录即可生成免费 HTTPS 试玩链接（发给抖音评论区/贴吧陌生人及发行商商务，手机 3 秒点开即玩）。
- 也可以不重新构建，直接在任何试玩链接后拼参数即时开启统计：
  `https://你的试玩地址/?telemetry=https://wanfa-telemetry.<你的子域>.workers.dev/collect&channel=douyin_v1`

### 第 3 步：手机实时看留存与发行及格线
浏览器打开：
`https://wanfa-telemetry.<你的子域>.workers.dev/stats?key=你的ADMIN_KEY`
重点盯 4 条硬红线（样本 ≥ 500 陌生人）：
- 首帧加载完成率 **≥ 85%**
- 5 分钟留存 **≥ 35%–40%**
- 次日回访（次留）**≥ 25%–30%**
- 模拟激励视频人均完播（IPU）**≥ 4.0 次/日**

---

## 四、中国版权保护中心（CPCC）个人免费软著提报速查表（¥0）

> 官网入口：[中国版权保护中心微平台 / 官网](https://www.ccopyright.com.cn/) → 实名认证（个人身份证）→ 计算机软件著作权登记（**个人线上自主登记官费 ¥0**，通常 30–60 工作日出电子证书，微信/抖音小游戏均认可）。

### 4.1 已自动生成的 2 份可直接上传 PDF（位于 `docs/copyright/`）
重新生成命令：`python scripts/generate-copyright-docs.py`
1. `docs/copyright/01_万法归宗游戏软件_V1.0_源程序鉴别材料_60页.pdf`
   - 严格 **A4 纵向、共 60 页（前 30 页连续开头 + 后 30 页连续结尾）、每页 50 行、0 空行、页眉统一 `万法归宗游戏软件 V1.0`、右上角连续页码 `1`–`60`、第 60 页自然闭合结束**。
2. `docs/copyright/02_万法归宗游戏软件_V1.0_用户操作说明书.pdf`
   - 含完整功能说明、架构说明、操作指南与清晰排版，页眉与版本号与源码和申请表 100% 一致。

### 4.2 官网填报逐栏对照（一字不要改，避免补正！）

| 官网申请表栏目 | 推荐填写内容（务必与 PDF 页眉 100% 一致） | 避坑提示 |
|---|---|---|
| **软件全称** | `万法归宗游戏软件` | 必须以「软件」结尾；且包含你未来微信小游戏名《万法归宗》，避免上架核名被拒 |
| **软件简称** | `万法归宗` | 可选填；填了则严格与小游戏名称保持一致 |
| **版本号** | `V1.0` | 必须大写 `V` 开头，勿填 `0.19.0` |
| **开发方式** | `独立开发` | 个人开发者选独立开发 |
| **开发完成日期** | 填写你实际完成日期（例如 `2026-12-15`），需早于或等于提交当日 | 不可填未来日期 |
| **发表状态** | `未发表`（若尚未公开发布上架） | 未在微信/应用商店正式上线前均选「未发表」，最省审核麻烦 |
| **权利取得方式** | `原始取得` | 个人自研选原始取得 |
| **权利范围** | `全部权利` | 个人自研全选 |
| **开发的硬件环境** | `x86_64 架构个人计算机（CPU 主频 2.4GHz 及以上，内存 8GB 及以上）；移动端测试设备（iOS / Android 智能手机，内存 4GB 及以上）` | 勿写具体电脑品牌型号 |
| **运行的硬件环境** | `支持 WebGL2 图形加速的智能手机（Android / iOS）或桌面计算机，内存 4GB 及以上` | 与小游戏实际运行环境一致 |
| **开发该软件的操作系统** | `Windows 11 / Windows 10` | 按你实际系统填写 |
| **软件开发环境/开发工具** | `Visual Studio Code、Node.js 20、Vite 6、TypeScript 5.8、微信开发者工具` | 客观真实即可 |
| **该软件的运行平台/操作系统** | `微信小游戏运行环境、抖音小游戏运行环境、Android、iOS、主流现代 Web 浏览器` | 与源码多端适配逻辑吻合 |
| **软件运行支撑环境/支持软件** | `微信基础库 3.0 及以上、抖音小游戏宿主环境、支持 WebGL2 与 HTML5 Canvas 的浏览器内核` | 切勿写成“无” |
| **编程语言** | `TypeScript`、`JavaScript`、`GLSL` | 按实际占比勾选 |
| **源程序量** | 填写脚本运行输出的**实际纯业务代码总行数**（见生成脚本控制台输出） | 必须如实填写，且与 60 页前后截取逻辑匹配（> 3,000 行） |
| **软件分类** | `应用软件` → `游戏娱乐`（或系统对应休闲游戏小类） | 勿选错为系统软件 |
| **开发目的** | `开发一款基于 WebGL2 实时渲染的 3D 国潮修仙题材策略塔防与肉鸽构筑轻量化小游戏软件，满足移动端低包体快开与单手休闲娱乐需求。` | 简明扼要 50–100 字 |
| **面向领域/行业** | `数字娱乐、移动休闲小游戏行业` | 简短规范 |
| **软件的主要功能** | `本软件提供 3D 国潮修仙山门防守战斗、五行元素场域实时演算与多跳因果反应、单手触控集火与灵塔布阵、局内升级三选一与分支进化、组合式道印神通编译、山海经图鉴收录、洞府闭关离线收益、灵脉道纹合成强化及多档画质自适应渲染等功能。` | 必须与操作说明书和源码完全呼应，**勿写任何充值/虚拟支付字样** |
| **软件的技术特点** | `1. 采用零 DOM 纯 Canvas2D 交互层与 Three.js WebGL2 引擎融合架构，主包体积控制在 2MB 以内并支持分包按需加载；2. 采用零 GC 空间哈希网格与 288 格 TypedArray 五行灵脉场域实时演算，兼顾低端移动设备流畅帧率；3. 采用多端统一适配层与三档画质自适应调度，支持横竖屏与微信/抖音小游戏环境无缝运行。` | 体现原创工程技术点，提高一次过审率 |
| **鉴别材料提交方式** | `一般交存` → 上传 `01_源程序_60页.pdf` + `02_用户操作说明书.pdf` | 个人免费登记选「一般交存」即可 |
