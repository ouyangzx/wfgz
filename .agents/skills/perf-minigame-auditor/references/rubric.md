# 《万法归宗》性能与小游戏包体评审量表

> 放行门槛：**总分 ≥ 88 分且 `vetoFlags` 为空**。

## 一、六维 100 分评审量表

| 维度 | 满分 | 90+ 商业级标准 | 不及格症状（< 70 分） |
| :--- | :---: | :--- | :--- |
| **1. 小游戏主包与分包体积 (`bundleAndSubpackage`)** | **20** | `dist-minigame/` 主包 ≤ 2.6 MB（远低于 4 MB 上限），重型贴图拆分至 `subpackages/vfx_pbr/`，Vite 0 告警 | 主包逼近 3.5+ MB 或超过 4 MB；未压缩大图进主包；出现 >500 KB 未拆包告警 |
| **2. DrawCall 与几何合批 (`drawCallsAndBatching`)** | **20** | 常规战斗 ≤ 140 DC、重度混战 ≤ 220 DC；场域严格 1 DC；高频 VFX 全走 `InstancedMesh`/合批池 | 单技能爆增 20+ DC；动态特效频繁 `scene.add` 散装子网格；静态场景未合批 |
| **3. CPU 热路径与零 GC (`cpuHotPathAndZeroGc`)** | **20** | 均帧耗 ≤ 6 ms、P99 ≤ 14 ms；碰撞走 `spatialGrid` O(1)；`update`/`renderHudOverlay` 严控 0 临时对象分配 | 帧循环内 `new Vector3/Set/Object`、O(N²) 线性扫怪、每帧 `measureText` 或整棵 DOM 重绘 |
| **4. GPU 显存与零泄漏 (`gpuMemoryAndDisposal`)** | **15** | 连续战斗 3–5 分钟 `renderer.info.memory.geometries / textures` 稳定在平台期，切换场景/重开无泄漏 | 每释放一次技能 `geometries` 或 `textures` 永久 +1；离屏 Canvas 贴图重复创建未缓存 |
| **5. 稳帧降级与三档画质 (`budgetDirectorAndPresets`)** | **15** | `VfxBudgetDirector` L0–L3 滞回防抖准确生效；`eco` 省电档关闭阴影+Bloom 帧耗降 ≥ 30%；低内存回调自动切 `eco` | 高压特效无上限堆叠；降档无滞回疯狂闪烁；省电档仍跑全分辨率阴影或 Bloom |
| **6. 启动速度与着色器预热 (`startupAndShaderWarmup`)** | **10** | 首屏秒开，无首次放技能卡顿（Shader 预编译/贴图懒加载平滑）；无同步大图解码阻塞主线程 | 首次放超武/Boss 登场卡顿 > 150ms；首帧同步生成过多超大离屏纹理 |

---

## 二、8 大性能一票否决红线 (`vetoFlags`)

命中任意一条直接禁止 Pass：

1. **`MAIN_PKG_OVER_4MB`**：`dist-minigame/` 主包超过微信/抖音 **4.00 MB** 硬上限（超过 2.80 MB 软红线需记 P1 预警）。
2. **`GPU_MEMORY_LEAK`**：战斗运行或重开多局后，`renderer.info.memory.geometries` 或 `textures` 持续净增长不回收。
3. **`DRAWCALL_EXPLOSION`**：常规战斗 DrawCalls > 180 或峰值 > 320，或新增单一技能造成 > 12 增量 DrawCalls 且未池化。
4. **`HOT_LOOP_GC_ALLOC`**：在 `update()` / `syncInstancedVisuals()` / `renderHudOverlay()` 高频热路径中存在明显的每帧对象/数组/几何/材质实例化。
5. **`P99_SPIKE_UNGUARDED`**：重度战斗 P99 帧耗 > 20 ms 且缺乏错峰队列/同屏上限或未接入 `VfxBudgetDirector` 降级保护。
6. **`UNCHUNKED_BUILD_WARNING`**：`npm run build` 产生 Vite 分包体积告警、缺失资源警告或未使用的超大依赖打入主包。
7. **`DOM_THRASHING_PER_FRAME`**：`ui.ts` 在 60FPS `pushHud` 热路径中每帧全量重写大段 `innerHTML` 或反复触发布局回流 (`offsetWidth`/`getBoundingClientRect`)。
8. **`FULL_RES_BLOOM_OR_UNPRUNED_SHADOW`**：无故将 Bloom 恢复为全分辨率，或让大量非关键小物件/粒子投射实时阴影。
