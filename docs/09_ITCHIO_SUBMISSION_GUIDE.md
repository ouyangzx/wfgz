# 《万法归宗》itch.io 零成本上架提交资料与操作手册

> **适用版本**：`v0.20.0`（WebGL2 HTML5 在线版 · 中英双语自动适配 + 可选 Capacitor Android APK）  
> **上架费用**：**¥0（完全免费，免版号、免软著、个人账号即可发布与收款/打赏）**  
> **配套打包命令**：`npm run build:itch`（产物输出至 `dist-itch/`；带埋点构建：`$env:VITE_TELEMETRY_ENDPOINT="https://<worker>.workers.dev/collect"; npm run build:itch`）

---

## 一、提交前准备总览（10 分钟搞定）

| 资料项 | 状态 / 路径 | 说明 |
|---|---|---|
| **HTML5 游戏包** | `dist-itch/wanfa-guizong-html5.zip` | 运行 `npm run build:itch` 一键生成（约 3.4 MB，根目录直接含 `index.html`，已校验 `base: './'`，内建中/英自动语言切换） |
| **动图封面 (GIF Cover，强烈推荐)** | `dist-itch/cover_630x500.gif` | `630 × 500 px` 5 秒实机飞剑+冰龙+雷链混战动图（≤ 3 MB，点击率比静图高 2–3 倍） |
| **静态备选封面 (Cover Image)** | `dist-itch/cover_630x500.png` | `630 × 500 px`（标准 1.26:1 比例，已基于项目主视觉与书法 Logo 合成） |
| **页面横幅 (Banner)** | `dist-itch/banner_1200x300.png` | `1200 × 300 px`（可选，用于美化 itch.io 游戏详情页顶部主题） |
| **实机截图 (Screenshots)** | 建议自行截取 3–5 张 `1280×720` 或 `390×844` | 见本文「第五节：实机截图推荐镜头清单」 |
| **可选 Android APK** | 通过 `npm run cap:sync` + Android Studio / GitHub Actions 构建 | 可作为额外下载文件挂在同一页面，扩大移动端玩家群 |

---

## 二、itch.io 后台逐项填写模板（直接复制粘贴）

登录 [itch.io](https://itch.io) → 右上角头像 → **Dashboard** → 点击 **Create new project**，按以下表格逐项填写：

### 2.1 基础信息（Basic Info）

| 字段 | 推荐填写值（直接复制） | 备注 |
|---|---|---|
| **Title** | `Myriad Dao: Wanfa Guizong (万法归宗)` | 中英双语标题，兼顾海外搜索与中文玩家识别；若只面向中文也可写 `万法归宗 - Myriad Dao` |
| **Project URL** | `https://<你的用户名>.itch.io/wanfa-guizong` | 简短易记，也可用 `myriad-dao` |
| **Short description or tagline** | `3D Xianxia Action-Roguelike Tower Defense — Forge spells, trigger 7 elemental reactions & slay Shan Hai Jing bosses in your browser!` | 控制在 150 字符以内，会显示在封面卡片下方和搜索结果中 |
| **Short description（纯中文备选）** | `3D 国潮修仙割草 × 288 格灵脉因果 × 站桩镇山塔防：御剑淬火、冰面导电、悟道创法，浏览器点开即玩！` | 若主要面向华语社群（B站/小红书/抖音引流）可选此条 |
| **Classification** | `Games` | 必选 |
| **Kind of project** | `HTML` | **核心选项！** 必须选 `HTML` 才会开启浏览器直接运行（Embed in page） |
| **Release status** | `In development`（或 `Released`） | 首次公开试玩建议选 `In development`（便于持续迭代发 Devlog）；若已锁定首版则选 `Released` |

### 2.2 定价与打赏（Pricing）

| 字段 | 推荐填写值 | 说明 |
|---|---|---|
| **Pricing** | `$0 or donate` | **强烈推荐！** 玩家可 0 元直接玩，同时允许喜欢游戏的海外玩家自愿打赏（支持 PayPal/Stripe 提现，先不绑定收款方式也可先设为 `No payments`，后续随时可改） |
| **Suggested donation** | `$2.00` | 仅在 `$0 or donate` 开启时有效 |

### 2.3 上传文件与网页嵌入设置（Uploads & Embed Options）

1. 点击 **Upload files**，上传 `dist-itch/wanfa-guizong-html5.zip`。
2. 上传完成后，**务必勾选**该文件下方的：
   - `[x]` **This file will be played in the browser**
   - `[ ]` （可选）若同时上传了 Android APK，则对 APK 勾选 `Android` 平台标签，不要勾选 played in browser。
3. 在下方 **Embed options** 区域严格按以下推荐配置：

| 设置项 | 推荐值 | 原因与避坑说明 |
|---|---|---|
| **Viewport dimensions** | **`1280 × 720`**（PC 横屏最佳体验）<br>或 **`450 × 800`**（主打 9:16 竖屏单手预览） | **推荐优先填 `1280 × 720`**（itch.io 桌面玩家占比 > 70%，配合页面内全屏按钮体验最震撼；同时勾选 Mobile friendly 手机打开自动铺满竖屏） |
| **Frame options** | 勾选 **`Click to launch in fullscreen`** 或 **`Embed in page`** | 建议选 **`Embed in page`** + 勾选 **`Fullscreen button`**，玩家一点即可在页内开打，也能一键全屏 |
| **Automatically start on page load** | **不勾选**（保持 Click to run） | Web Audio 音效与 WebGL2 初始化需要用户首次点击手势，且不自动启动能避免低配浏览器卡顿 |
| **Mobile friendly** | **勾选 `[x]`** | 本项目天生做了 9:16 竖屏触控自适应，勾选后手机访问会显示全屏启动按钮 |
| **Enable scrollbars** | **不勾选 `[ ]`** | 防止游戏内滚轮或拖拽误触页面滚动条 |
| **SharedArrayBuffer support** | **不勾选 `[ ]`** | 本项目纯单线程 WebGL2，无需 `SharedArrayBuffer`，关闭可避免 COOP/COEP 跨域限制 |

### 2.4 分类、标签与平台属性（Details）

| 字段 | 推荐填写值 |
|---|---|
| **Genre** | `Action` 或 `Strategy`（推荐 **`Action`**，割草爽感转化率高） |
| **Tags（最多 10 个，按热度排序）** | `tower-defense`, `roguelike`, `3d`, `action`, `bullet-heaven`, `xianxia`, `magic`, `strategy`, `singleplayer`, `webgl` |
| **App store links** | 暂留空（后续上 TapTap / Google Play 后补填） |
| **Custom noun** | 留空（默认 `game`） |
| **Community** | 选择 **`Comments`**（开启评论区收集第一批陌生人反馈与 Bug 报告） |
| **AI Generation Disclosure** | 如实选择 **`Yes`**（勾选 **Graphics / Textures** — 说明部分 3D PBR 贴图与立绘采用了 AI 辅助烘焙与人工精修，符合 itch.io 合规政策，避免被举报下架） |

### 2.5 元数据（Metadata — 位于页面编辑或 More 区域）

- **Inputs**：`Mouse`、`Keyboard`、`Touchscreen`
- **Average session length**：`A few minutes`（单局 3–8 分钟快节奏）
- **Languages**：`English`, `Chinese (Simplified)`（海外 itch.io 访客自动进入英文界面，顶栏支持一键 `🌐 中文 / 英文` 瞬切）
- **Accessibility**：`One button / One-handed friendly`（站桩单手可玩）

---

## 三、详情页介绍文案（Description — 中英双语，直接复制）

> 可直接整体粘贴到 itch.io 的 **Description** 编辑器中（支持富文本或点击 `</>` 切 HTML/Markdown 粘贴）。英文置顶服务全球玩家，中文紧随其后方便国内直链玩家。

```markdown
## ⚔️ About The Game | 关于《万法归宗》

**Myriad Dao: Wanfa Guizong (万法归宗)** is a **3D Guochao Xianxia Action-Roguelike Tower Defense** game built with Three.js WebGL2. Play directly in your browser on PC or mobile — **no download required!**

Stand atop the Qingyun Bagua Terrace as a Sword Immortal, command flying swords, glacial dragons, thunder chains, and crimson fire vortexes across a **288-tile Seven-Element Leyline Grid**, deploy spiritual defense towers, and survive relentless waves of mythical *Shan Hai Jing* (山海经) bosses.

> **Language Note**: Supports **English & Simplified Chinese** out of the box (auto-detects your browser language on itch.io, with a one-click `🌐 中文 / EN` switcher in the Lobby and HUD)!

---

### ✨ Key Features | 核心特色

- **⚡ 288-Tile Elemental Causality Grid（288 格七行灵脉因果）**  
  Every spell paints real-time elemental fields onto the arena. Fly swords through fire to ignite **Flaming Blades**, channel lightning across ice paths for **Full-Arena Superconduct**, and trigger **7 elemental reactions** (Superconduct, Ice Shatter, Vaporize, Overload, Magma Quake, Plague Detonate, and Wood-Water Bloom).
- **🐉 Dual-Spell Ascension & Branches（法术分歧进化 & 双法合道超武）**  
  Evolve core spells into distinct archetypes (e.g. *Giant Sky-Cleaving Sword*, *Tempest Chakram*, or *Myriad Homing Swords*) and fuse paired elements into screen-clearing **Ascended Formations**!
- **⛩️ Tactile One-Handed Tower Defense（站桩镇山 & 拖放灵塔）**  
  Click enemies to focus fire, tap battlefield encounters (Spirit Springs, Ancient Sword Steles, Bounty Imps) to claim instant rewards, and drag-and-drop spiritual towers to form the **Tri-Tower Zhuxian Array**.
- **🧪 Spell Forging Pavilion（万法参悟台）**  
  Combine elements, carriers, trajectories, and modifiers to forge your own signature custom spell mid-run.
- **👹 Mythical *Shan Hai Jing* Bosses（山海经大妖首领战）**  
  Challenge multi-phase bosses like the Blazing Fiend, Ancient Treant King, Abyss Dragon, Xiang Liu, Zhu Yin, Tao Tie, and Nine-Tailed Fox across 30 chapters & endless/trial modes.

---

### 🎮 Controls | 操作说明

| Action / 操作 | PC (Keyboard & Mouse) | Mobile / Touch（手机触屏） |
|---|---|---|
| **Focus Target / 集火与拾取奇遇** | Left Click on arena / 鼠标左键点击战场或奇遇 | Single Tap / 单指点击 |
| **Deploy Tower / 拖放部署灵塔** | Drag tower button or press **`E`** / 拖拽灵塔或按 `E` | Long-press & drag / 长按拖拽落阵 |
| **Cycle Tower Type / 切换灵塔类型** | **`R`** | Tap tower switcher / 点击切塔 |
| **Sword Parry Wave / 剑意破招（反斩红圈）** | **`Space`** or **`Shift`** | Tap Parry button / 点击破招键 |
| **Golden Dharma Ultimate / 剑仙法相大招** | **`Q`** | Tap Ultimate button / 点击法相键 |
| **Manual Spell Cast / 手动触发法术** | **`1` – `5`**（auto-cast active by default / 默认自动施法） | Tap spell slot / 点击法术槽 |
| **Spell Forge / 万法参悟台** | **`F`** | Tap Forge button / 点击参悟 |
| **Compendium / 万法图鉴** | **`B`** | Tap Compendium / 点击图鉴 |
| **Quick Pick Upgrade / 升级三选一快捷选择** | **`1` / `2` / `3`** (`R` to reroll) | Tap card / 点击卡牌 |
| **Pause / 暂停** | **`Esc`** or **`P`** | Tap Pause / 点击暂停 |

---

### 🌐 Web Playtest Note | 网页试玩说明

- **100% Free to Play**: The browser build runs entirely client-side with local save (`localStorage`). Optional reward prompts in the Web version use a built-in quick preview timer (no external third-party ad trackers).
- **Performance Tips**: Uses WebGL2. If you experience frame drops on integrated graphics or older mobile devices, switch the quality preset to **Eco / Medium** inside the in-game settings.

---

### 💬 Feedback Wanted! | 欢迎反馈

This is an indie solo/small-team passion project. Leave a comment below if you:
- Hit any visual glitches or browser compatibility issues (please mention your browser & device)
- Have ideas for crazy elemental combos or balance tweaks
- Want to see full **English localization** prioritized next!
```

---

## 四、视觉素材清单与规范

### 4.1 已自动生成的开箱即用素材（位于 `dist-itch/`）

| 素材用途 | 文件路径 | 分辨率 | 上传位置 |
|---|---|---|---|
| **封面图 (Cover Image)** | `dist-itch/cover_630x500.png` | `630 × 500 px` | Edit project → **Cover image**（必填，否则不会出现在 itch.io 列表推荐流！） |
| **页面横幅 (Header Banner)** | `dist-itch/banner_1200x300.png` | `1200 × 300 px` | View page → 右上角 **Edit theme** → **Banner** |

> 主题配色建议（点击游戏页右上角 **Edit theme** 设置，让整个页面呈现国潮玄青黑金高级感）：
> - **Background（网页底色）**：`#071115`
> - **Inner Background（正文底色）**：`#0c1a20`
> - **Text（正文文字）**：`#e8eef2`
> - **Link（链接与按钮高光）**：`#f5c542`（鎏金色）
> - **Button（按钮底色）**：`#164e63`（青玉色）

### 4.2 实机截图（Screenshots — 建议补拍 4–5 张）

itch.io 极度看重**真实游戏实机画面**，请运行 `npm run dev` 打开 `http://localhost:5173/`（浏览器按 `F12` 选 `1280×720` 横屏或 `390×844` 竖屏）截取以下 **5 个高转化镜头**：

1. **主战斗割草全景**（必拍）：飞剑齐发 + 沧溟冰龙盘旋 + 地面灵脉高亮 + 妖潮与伤害跳字同屏。
2. **元素反应爆发瞬间**（必拍）：触发「极寒超导」紫雷连锁或「雷火天劫」爆炸的高光帧。
3. **山海经大妖 Boss 战**：Boss 血条 + 预警红圈 + 三塔诛仙阵连线画面。
4. **悟道三选一 / 分支进化界面**：展示国潮卡牌立绘与构筑深度。
5. **万法参悟台 / 主界面大厅**：展示自创神通或 5-Tab 养成与法相视觉。

> **小技巧**：可以用免费的 ScreenToGif / OBS 录一段 **5 秒满屏飞剑+冰龙+雷链的 GIF**（≤ 3MB）上传作为 `Cover image` 动图，itch.io 首页列表点击率通常能提升 **2–3 倍**！

---

## 五、一键构建与更新流程

### 5.1 生成最新版 itch.io HTML5 上传包

```bash
# 一键执行：TypeScript 校验 -> Vite Web 生产构建 -> 合规检查 -> 生成 dist-itch/wanfa-guizong-html5.zip
npm run build:itch
```

打包脚本 [`scripts/build-itch.mjs`](../scripts/build-itch.mjs) 会自动完成以下防踩坑校验：
- 确认 `dist/index.html` 位于 ZIP **最顶层根目录**（避免手动压缩多套一层 `dist/` 文件夹导致 itch.io 报找不到 `index.html`）
- 确认所有资源引用均为相对路径 `./`（适配 itch.io 的 iframe 子路径沙盒）
- 确认文件总数 `<= 1000`、总压缩体积远小于 itch.io 上限（当前仅约 **4–5 MB**）

### 5.2 可选：使用 itch.io 官方 `butler` 工具 5 秒增量更新

首次在网页手动上传发布后，后续更新版本可下载 [butler](https://itch.io/docs/butler/) 命令行一键推送：

```bash
butler login
npm run build
butler push dist <你的itch用户名>/wanfa-guizong:html5 --userversion 0.19.0
```

### 5.3 可选：开启零成本玩家漏斗统计

如果你想看 itch.io 玩家玩了多久、留存多少，可直接复用 [`docs/08_LAUNCH_QA_AND_COPYRIGHT_GUIDE.md`](./08_LAUNCH_QA_AND_COPYRIGHT_GUIDE.md) 中的免费 Cloudflare Workers 统计端点：

```powershell
$env:VITE_TELEMETRY_ENDPOINT="https://wanfa-telemetry.<你的子域>.workers.dev/collect"
npm run build:itch
```

---

## 六、上线前自测检查清单（Pre-Flight Checklist）

上传后先保持页面底部 **Visibility & access** 为 **`Draft`（草稿）**，点击 **Save & view page** 在真实 itch.io 沙盒里测完以下 6 项，再切换为 **`Public`（公开）**！

- [ ] **非白屏秒开**：点击 `Run game` 后 3 秒内进入标题画面，按 `F12` 控制台无 `404` 或 `CORS` 报错。
- [ ] **音频正常解锁**：点击开始游戏后，飞剑、冰龙、升级音效正常播放；切换浏览器标签页后声音自动静音，切回恢复。
- [ ] **全屏与缩放正常**：点击右下角 Fullscreen 按钮全屏不裁切 HUD；手机浏览器访问可正常单指点选与拖拽灵塔。
- [ ] **快捷键无冲突**：战斗中按 `Space` 释放剑意破招时页面不会向下滚动（代码已做 `e.preventDefault()` 拦截）。
- [ ] **本地存档生效**：打完一局或升级天赋后刷新网页，存档与境界进度正常保留。
- [ ] **公开发布确认**：确认封面图已显示、至少上传了 3 张实机截图、AI Disclosure 已如实填写，将 **Visibility** 切为 **`Public`** 并保存！
