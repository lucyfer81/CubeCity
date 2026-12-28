# Fork 技术栈升级与功能开发路线图

> by: lucyfer81
> 日期: 2026-12-26（同日修订：移动端 cherry-pick 前置到 Tailwind 4 之前；补 glsl 插件连带升级、`resources.js` 死 loader、smoke 加强项）；2026-12-27：阶段 2.5 改为精确取文件，见 §3.2；阶段 3 已执行，升级工具未覆盖的项与行高亚像素问题见 §5 阶段 3
> 基线: fork 自 hexianWeb/CubeCity @ 0191f51（2025-10-28，上游已停更）

## 1. 背景与结论

上游项目 2025-10 之后停止代码维护，制定本路线图时距停更已约 14 个月。本路线图基于依赖版本、上游 39 个 issue 和本仓库代码的核查。现已完成阶段 0～3（含 2.5）：回归安全网、渲染与构建升级、移动端布局骨架和 Tailwind 4 迁移均已落地。

**阶段 3.5 与阶段 3.6 均已通过验收；基线分支合并后可进入阶段 4 的玩法开发。阶段 5 的内部重构不阻塞玩法。**

## 2. 技术栈初始盘点

以下为路线图制定时的记录，不代表当前锁定版本；当前依赖以 `package.json` / `pnpm-lock.yaml` 为准，分批升级记录见阶段 3.5 与 3.6。

### 2.1 需要升级的依赖

| 依赖 | 初始锁定 | 最新（2026-12） | 说明 |
| --- | --- | --- | --- |
| `cannon` | 0.6.2 | **已废弃** | 唯一废弃级：原版 2015 年起无维护。迁移到社区 fork `cannon-es@0.20`（API 兼容，含 `text-mesh.js` 用到的 `ConeTwistConstraint`），不选 `rapier`（API 完全不同，本项目物理用量极小不值得）。注意 cannon-es 有 CJS 入口（`dist/cannon-es.cjs.js`），但 ESM 入口**无 default export**，`import CANNON from 'cannon'` 须改为 `import * as CANNON from 'cannon-es'`（命名空间导入）。使用点：`src/js/world/physics-world.js`、`text-mesh.js` |
| `vite` | 5.4.11 | 8.4.6 | 落后 3 个大版本；Vite 8 已以 Rolldown 为默认、依赖中不再有 esbuild/rollup，要求 Node ≥20.19。连带 `@vitejs/plugin-vue` 5→6、`@vitejs/plugin-legacy` 5→8、**`vite-plugin-glsl` 1.3.1→1.6.4**（锁定版 peer 只声明到 `^6`，1.6.4 已放开为 `>= 3.x`；5 个自定义 shader 的 `#include` 解析依赖它） |
| `tailwindcss` | 3.4.17 | 4.3.5 | v4 架构重写（CSS-first + `@tailwindcss/vite`），可删 `tailwind.config.cjs` 与 postcss 链中的 `tailwindcss/nesting`、`autoprefixer` |
| `pinia` | 3.0.3 | 4.1.1 | 落后 1 个大版本 |
| `sass` | 1.83.0 | 2.3.0 | 源码无已弃用 `@import`，迁移成本低 |
| `@playwright/test` | 1.49.1 | 1.66.1 | — |
| `@antfu/eslint-config` / `eslint` | 4.10 / 9.x | 10.0 / 10.x | — |
| `three` | 0.172.0 | 0.188.0 | 按月发版无 LTS（2026 年已放缓至约两月一版）。r182 重做阴影系统，**r186 已移除 `PCFSoftShadowMap` 并 warn**——逐版核对 r173~r188 的 deprecation/remove 条目后，这是本项目唯一命中的破坏点（`renderer.js:26`）。r183 弃用的 `Clock`、r185 弃用的 `Matrix4.scale/rotate/translate`（`factory.js` 用的是 `BufferGeometry` 的同名方法）均未命中 |

### 2.2 健康、无需动的部分

- `vue@3.5.x`、`vue-i18n@11`、`mitt`、`husky@9`、`tweakpane@4`、`postcss@8` 均为当前大版本
- `gsap`、`countup.js` 只差 minor

### 2.3 工程问题（不属于版本过时，但优先处理）

1. **无测试**：`playwright.config.js` 指向 `./tests`，目录不存在（模板遗留）。`test:*` 脚本实际不可用——升级无回归安全网
2. 双 lockfile 混用（`yarn.lock` + `pnpm-lock.yaml`），应删一留一
3. `"vue": "3"` 裸 major 版本 spec，应写 `^3.5.x`
4. `@vitejs/plugin-legacy` 对纯 WebGL 游戏收益极低（Vue 3 本身不支持 IE11），建议砍掉并收紧 browserslist
5. `partytown` 模板遗留：`vite.config.js` 仍在生成 `dist/~partytown`，但代码零引用
6. `typescript` 为幽灵依赖：全项目无 `.ts` 文件，可移除（已核实 `@antfu/eslint-config` 10.0 的 peer 中无 typescript，仅做存在性探测；Pinia 4 的 typescript 也是 optional，删了无人报缺）
7. **`resources.js` 死 loader 进 bundle**：`sources.js` 只用了 `gltfModel` 与 `cubeTexture` 两种类型，但 `resources.js` 顶层 import 并实例化了 FBX/OBJ/EXR/RGBE/SVG/Font/KTX2/DRACO 共 9 个 loader，全部打包，还硬编码了 gstatic / unpkg 的远程 decoder 路径——比 partytown 更影响体积，应一并清理
8. `road.js:1` 深度导入 `three/src/math/MathUtils.js`：r188 的 exports 仍放行 `./src/*`，不会破，但不受 semver 保护，顺手改 `THREE.MathUtils.DEG2RAD`
9. `postinstall` 写成 `"husky & playwright install"`（`&` 是后台符而非 `&&`，husky 被丢到后台），且 `playwright.config.js` 配了三浏览器，install 会下载全套；smoke 只需 chromium

## 3. 上游 issue 筛选结果

对上游 39 个 issue 逐一核查并结合本地代码验证，有效项如下：

### 3.1 仍有效的 Bug

| # | 问题 | 代码证据 | 修复成本 |
| --- | --- | --- | --- |
| #37 | 建造侧栏价格标签用了电力图标 | `BuildingSidebar.vue:97` 显示 `cost` 却硬编码 `⚡`（应为 `💰`；`BuildingDetail.vue` 映射正确，仅侧栏有问题） | 一行；✅ 阶段 1 已修（见 §5），防回归见 `tests/phase1.spec.js` |
| #38 | 拆除道路后建筑失邻仍正常运转 | `interactor/utils.js:13` `canPlaceBuilding` 建造时校验邻路（风电/公园豁免，`handlers.js:47` 文案佐证），但 `confirmDemolish`（`handlers.js:207`）无联动复检 | 中等，涉及规则设计；**动代码前须先定规则**：拆路后邻建筑是停产、降级还是宽限警告（产品决策） |

注：#38 本质是"半成品规则"，修复它 = 打通"道路连通性"玩法地基，可与新玩法一次完成。

### 3.2 有效的功能请求

| # | 内容 | 备注 |
| --- | --- | --- |
| #14 | 动态事件系统（经济危机、移民潮、能源短缺等） | 作者 roadmap 首位（TD.md） |
| #12 | 动态经济 + 失败条件（连续负债/人口归零/污染爆表） | 同上 |
| #35 + #31 | 移动端适配（呼声最高） | `wendao2004/dotCity` 的 `mobile-style` 分支**基于 `0191f51`、与本仓库基线完全同源**，仅多 3 个 commit（2026-05-09）、23 个文件；改动几乎全在 `TopBar` / `BuildingSidebar` / `DashboardFooter` / `GuideModal` / `AppLayout.vue` 与 `global.css`，js 仅微调。**逐文件核查后只有 `AppLayout` / `BuildingSidebar` / `BuildingDetails` 做了真正的 `md:` 双布局，可整文件取入**；`TopBar` / `DashboardFooter` / `GuideModal` 是替换式重写（0 个 `md:`，TopBar 丢 i18n、音量滑块、地图入口），`AudioManager.vue` / `resources.js` 是 uniapp 桥接，`2ab2ad8` 全部是画质降级，均不可直接进。见 `docs/superpowers/plans/2026-12-27-phase-2-5-mobile-layout.md` |
| #25 | 风电样条线特效 | 纯视觉增强，项目已有 shader 基础（`src/shaders/`） |
| #19 | Pinia store 分层重构 | 内部工程优化，非用户价值 |

### 3.3 不跟进

- #39 多人在线改造：与单机定位冲突，上游已关闭
- #32 / #41：第三方 fork 推广与致谢
- 其余 30 个已关闭 issue 均在 2025-07~08 活跃期伴随代码修复，最终版已生效

## 4. 分层原则

| 层 | 涉及目录 | 与升级的关系 |
| --- | --- | --- |
| 游戏逻辑层 | `src/stores/`、`src/hooks/`、`src/js/tools/interactor/` | 玩法规则可以先设计；本路线将实现放在依赖收尾后，避免同时改状态行为与运行时 |
| 构建层 | `vite.config.js`、插件、lockfile | 升级独立于业务代码 |
| 样式层 | `src/components/*.vue`、Tailwind 配置 | 移动端适配与 Tailwind 4 迁移都重写样式，**强耦合**。项目命中 Tailwind 4 改名/改值的类共 133 处（`rounded` 72、`shadow` 38、`blur` 8、`ring` 4、`outline-none` 2…），升级工具会重写这些文件——所以 **mobile-style 必须在 Tailwind 4 之前按文件提前取入**（实际用 `git checkout <sha> -- <path>`，非 `git cherry-pick`，见 §5 阶段 2.5）；先升再合，23 个文件大面积冲突 |
| 渲染层 | `src/js/renderer.js`、`src/js/world/environment.js`、`src/shaders/` | 样条线/昼夜/Bloom 应写在新 three 上，**强耦合** |
| 状态层 | `src/stores/useGameState.js` | Pinia 3→4 在阶段 3.5 保持现有 store 结构和存档格式；#19 分层留到阶段 5 |

## 5. 执行路线图

```
阶段 0（已完成）  建安全网
阶段 1（已完成）  低风险升级 + 顺手修 bug
阶段 2（已完成）  构建层升级
阶段 2.5（已完成）合入移动端布局骨架（在 Tailwind 4 之前）
阶段 3（已完成）  样式层升级（连同移动端样式一次转换）
阶段 3.5（已完成）依赖收尾与回归验证
阶段 3.6（已通过）技术栈基线
阶段 4（待办）    玩法开发
阶段 5（待办）    内部优化，不阻塞玩法
```

### 阶段 0：建回归安全网（半天）

- 安装依赖（定 pnpm 为唯一包管理器，删 `yarn.lock`），`pnpm dev` 跑通；顺手拆 `postinstall`：husky 移到 `prepare`，`postinstall` 只留 `playwright install chromium`
- 写一个最小 Playwright smoke：打开页面 → 建造一个建筑 → 刷新验证存档恢复。这是后续所有变更的回归底线。三个设计要点：
  - **建造走 `page.evaluate` 调 Pinia action（`setTile`）**，不要模拟点击 3D canvas——依赖相机位置与 raycast，极脆弱
  - **断言 console 无 warn/error**：three 的弃用全是 `console.warn`，升级后一跑即知哪里要改，比翻 changelog 可靠
  - **加一张 canvas 截图基线**（`toHaveScreenshot`）：r182 阴影重做后视觉一定变，纯功能 smoke 照样绿，需要人工看一眼是否可接受
- `playwright.config.js` 补 `webServer` 与 `baseURL`，只保留 chromium 项目
- 可选：补 CI（GitHub Actions 跑 lint + smoke）

### 阶段 1：低风险升级 + 顺手修复（1 天）

- **#37**：`BuildingSidebar.vue:97` `⚡` → `💰`（一行）
- `cannon` → `cannon-es`（API 兼容；cannon-es 有 CJS 入口，但 ESM 无 default export：`import CANNON from 'cannon'` 改 `import * as CANNON from 'cannon-es'` 命名空间导入，否则 dev 模式报 "does not provide an export named 'default'"）
- `three` 0.172 → 0.188：改动集中在 `renderer.js` / `environment.js`，顺带把 `PCFSoftShadowMap` 换成新版 `PCFShadowMap`（阴影质量亦提升）；`road.js` 深度导入改 `THREE.MathUtils.DEG2RAD`；`examples/jsm` 与 `addons` 两种 addons 路径统一为 `three/addons`
- 每项独立 commit，每步跑阶段 0 的 smoke（含 warn 断言与截图）

### 阶段 2：构建层升级（1-2 天）

- Vite 5 → 8 直升（Vite 8 本身即 Rolldown，**不再需要 `rolldown-vite` 过渡**，那只会多一个变更面）+ `@vitejs/plugin-vue` 5→6
- **`vite-plugin-glsl` 1.3.1 → 1.6.4 连带升级**，否则卡在 peer 声明上
- `vite.config.js` 的 `__dirname` 改 `import.meta.dirname`（ESM 配置更规范，Node ≥20.11）
- 顺手清理：砍 legacy 插件 + 收紧 browserslist、删 partytown、删幽灵 typescript、`"vue"` 版本 spec 修正、**精简 `resources.js` 死 loader**（只留 GLTF + CubeTexture + Texture）

### 阶段 2.5：合入移动端布局骨架（半天，须在 Tailwind 4 之前）

- 不用 `cherry-pick`，用 `git checkout 2ab2ad8 -- <path>` 精确取入 `AppLayout.vue`、`BuildingSidebar.vue`、`BuildingDetails.vue` + `app.webmanifest` + `interactor/utils.js`；`index.html` 只取 viewport 禁缩放与 meta 文案（当时按计划保留 Google Fonts；字体自托管是后来在 92cc9d8 提前完成的，见阶段 4 第 3 项），`global.css` 只取 `-webkit-tap-highlight-color` 与 `-webkit-overflow-scrolling`
- 不进：`TopBar` / `DashboardFooter` / `GuideModal`（替换式重写）、`App.vue` / `useGameState.js`、`AudioManager.vue` / `resources.js`（uniapp）、`2ab2ad8` 全部 js（画质降级）、两个 lockfile
- 桌面零回退由 `tests/mobile-layout.spec.js` 源码约束 + smoke 追加的桌面布局断言 + 截图基线不变钉住；移动端 390×844 有视口测试
- TopBar / 底栏 / 指南弹窗的移动端布局、两步点选交互、canvas 的 `touch-action: none`，留到阶段 4 第 3 项（其中的字体自托管已于 92cc9d8 提前完成，其余仍待阶段 4）

### 阶段 3：样式层升级（1 天）

- Tailwind 3 → 4：用官方迁移工具 `npx @tailwindcss/upgrade`（4.3.5）自动完成——133 处改名/改值类、`@tailwind` 指令 → `@import "tailwindcss"`、`darkMode: 'class'` → `@custom-variant`、`prettier-plugin-tailwindcss` 0.6 → 0.8 一并处理；**连同阶段 2.5 合入的移动端样式一次转换**，这就是把它前置的原因
- 手工收尾：`tailwind.config.cjs` 中引用 CSS 变量的颜色（`primary` / `secondary` / `tertiary` / `accent-primary`）迁到 `@theme inline`；删除 `postcss.config.cjs` 中的 `tailwindcss/nesting` 与 `autoprefixer`（v4 内置）
- 注意 v4 浏览器底线为 Safari 16.4+ / Chrome 111+ / Firefox 128+，若移动端目标含更旧 iOS 需在此时决策

**实际执行（2026-12-27）**——升级工具只覆盖了"类名重写 + 配置迁 CSS + prettier 插件升级"，下面这些是靠对比升级前后构建产物的 class 选择器集合、逐像素测量布局才揭出来的：

- 工具未做、须手工：`postcss.config.cjs` 含 `require()` 动态写法不能自动迁移；`@tailwindcss/vite` 未自动安装；`bg-opacity-*`（3 处）未合并成 `bg-black/60` 写法——v4 已无此类，不修则确认/恢复弹窗的遮罩变成不透明纯黑
- **v4 行高亚像素偏移**：`text-sm` 等的默认行高从绝对值 `1.25rem` 改为无量纲比率 `calc(1.25 / 0.875)`，乘 font-size 后带浮点误差，Chrome 按 1/64px 量化时每个文本行矮 1/64px，顶栏/底栏累积后 canvas 落在非整数坐标，smoke 截图基线 440 → 441px。在 `@theme` 里把 `--text-*--line-height` 恢复为 v3 的绝对值后逐像素一致
- 内容来源：v4 默认扫描整个项目根，`docs/*.md`、`.cursor` 规则里提到的类名（本文件 §4 统计的"rounded 72、shadow 38"）全成了候选。改为 `@import 'tailwindcss' source('..')` + `@source '../../index.html'`，精确等价 v3 的 `content`；另加 `@source not '../shaders'`
- i18n 文案内嵌的 `<kbd class="...">`：v3 下 JSON 不在 `content` 里，`px-1.5` / `bg-blue-500` / `text-[#ff4402]` 等从未生成（存量缺陷），只有碰巧别处也用到的 `rounded` 生效，而 v4 又没有裸 `rounded`。显式 `@source '../assets/i18n'` 并把文案里的 `rounded` 改为 `rounded-sm`，两者一并修好
- postcss 链整删（比计划多删 `postcss-import` / `cssnano`）：前者 Vite 内置同功能且项目无 `@import`，后者在 dev 下把 CSS 压成单行、对 v4 的 `calc(infinity * 1px)` 报词法错误，生产压缩已由 Vite 8 的 Lightning CSS 承担；`autoprefixer` / `cssnano` / `postcss-import` / `postcss` 四个依赖一并移除
- Preflight 差异兜底（`@layer base`）：v4 不再给 `button` 设 `cursor: pointer`（23 个按钮仅 5 个带 `cursor-pointer`）；默认边框色改为 `currentcolor`，工具生成的 gray-200 兼容块保留
- 浏览器底线：`.browserslistrc` 的 `firefox >= 114` 低于 v4 底线 128（v4 依赖 `@property`，Lightning CSS 无法降级），改为 `>= 128`；`safari` / `ios_saf >= 16.4` 已满足，移动端目标无需调整
- 钉子：`tests/phase3.spec.js`（依赖与文件、`@theme` / `@theme inline` 结构、行高覆盖、已删类名、来源配置、dev 产物）；smoke 截图基线不变

### 阶段 3.5：依赖收尾与回归验证

**范围**：更新仍在使用的直接依赖到经验证兼容的最新稳定版。执行时用 `pnpm outdated` 和 registry 元数据核对版本、Node 要求及 peer 依赖；`@types/node` 对齐 CI 的 Node 大版本。记录暂缓项及原因，不以 `outdated` 清零为验收条件；不改玩法、不拆 store、不主动改变存档格式。

1. **运行时**：在升级前用当前版本生成一份旧存档样本，先加恢复测试并在升级前跑通。再升级 Vue 同大版本更新与 Pinia 3→4，核对 `@vue/devtools-api` 和 `pinia-plugin-persistedstate` 兼容性。验收旧存档经「继续」恢复，以及新存档写入后刷新恢复；保留现有 `gameState` 键、存档格式和 store 接口。
2. **Playwright**：单独升级并安装其对应的 Chromium，跑 dev、生产预览和移动端回归。若 canvas 截图变化，先确认是可接受的浏览器渲染差异，再更新基线，不直接覆盖快照。
3. **其余依赖**：Sass、ESLint / Antfu、Commitlint 分批升级，其他兼容更新按用途归组。先核对 ESLint 相关插件的 peer 和实际配置用法；按批跑相关检查，避免把全量格式重排混进升级。

**验收**：各批次独立提交；收尾在 CI 同版本的 Node 上验证冻结锁文件安装、`pnpm lint` 和完整 `pnpm test`（含 `pnpm build` + 生产预览）。确认现有功能、旧存档与截图没有未经确认的回归。阶段 4 前新增的阶段 3.6 不重开本阶段的验收。

**执行方式**：本节即执行清单，不另写逐命令计划。若发现必须改存档格式、提高 Node 支持底线或引入大范围代码迁移，只为受影响批次补短方案并先确认，不拖住其他独立批次。

**实际执行（2026-12-27）**：

- 运行时：升级前用 Pinia 3.0.3 实际生成 `tests/fixtures/game-state-pinia-3.txt`，先验证旧存档能经「继续」恢复；升到 Vue 3.5.48、Pinia 4.1.1、`pinia-plugin-persistedstate` 4.7.1 后在 dev 和生产预览重新验收，保留 `gameState` 键、格式和 store 接口。显式安装 Pinia 4 必需的 `@vue/devtools-api` 8.2.1；没有修改 `src/`。
- Playwright 1.66.1（Chromium 161，revision 1260）独立验证 dev、生产预览及 390×844 移动端；原 canvas 截图基线通过，未更新快照。
- 其余分批：Sass 1.109.0、ESLint 9.39.5、Commitlint 20.5.3、Prettier 3.10.3、GSAP 3.15.1、CountUp 2.10.1。移除 ESLint 配置未使用的 7 个直装插件/配置包和 Vite 默认 Oxc 构建未用的 Terser；保留 Antfu 自带的插件，不重排源文件。

| 暂缓项 | 已验证版本与原因 |
| --- | --- |
| Sass 2.3.0 | 保留 1.109.0；Vite 8.4.6 的 `sass` peer 仍是 `^1.70.0`，2.x 虽能构建，但不符合声明。 |
| ESLint 10 / Antfu 10 | 保留 9.39.5（9.x 已停止支持）/ 4.10.1。ESLint 10 将 Node 22 的最低补丁线从 22.12 提到 22.13；Antfu 10 的 Unicorn 依赖要求 Node 22。试升 Antfu 4.19 / 6.7 也会解析到要求 Node 22 的 Vitest 插件，产生 TypeScript peer 冲突及现有 lint 规则差异，暂不加覆盖或批量改源码。 |
| Commitlint 21 / vue-i18n 11.6 | Commitlint 20.5.3 和 vue-i18n 11.3.2 保留 Node 20.19 支持；新版分别要求 Node ≥22.12 / ≥22。 |
| `@types/node` 26 | 保留 registry 中最新的 22.x（22.20.8），对齐 CI。 |

**收尾验证**：在 CI 同大版本 Node 22.24.0、pnpm 10.33.2 上，从无 `node_modules` 状态通过 `pnpm install --frozen-lockfile --strict-peer-dependencies`；`pnpm lint` 为 0 错误、11 条 JSDoc 警告；`CI=1 pnpm test` 22 项全通过（含生产构建和预览、旧存档恢复、新存档刷新、移动端和截图）——22 项是阶段 3.5 当时的用例数；字体自托管 92cc9d8 新增 `tests/fonts-check.spec.js` 后为 23 项，修订核查时已在同版本 Node/pnpm 全量复跑通过。另外在 Node 20.19.0 验证了 lint、build 和 Commitlint，未提高文档中的 Node 支持底线。

### 阶段 3.6：阶段 4 前的技术栈基线

按 [阶段 3.6 设计](superpowers/specs/2026-12-27-phase-3-6-tech-stack-baseline-design.md)实施，不改玩法、存档、视觉或浏览器目标。

| 范围 | 实施版本与说明 |
| --- | --- |
| 运行环境 | 当时使用 Node.js 26.15.1 LTS（`.nvmrc`）、`@types/node` 26.6.12、pnpm 12.31.0（`packageManager`） |
| GitHub Actions | checkout 7.0.1、setup-node 7.2.0、pnpm/action-setup 6.1.1、upload-artifact 7.0.2 |
| 应用与样式 | vue-i18n 11.7.0；移除 Sass，两份样式按原顺序迁为原生 CSS |
| 工程检查 | ESLint 10.17.0、Antfu 10.0.0、Commitlint CLI / Conventional 配置 21.3.0。TypeScript 6.0.3 只用于间接 peer，不引入为应用直接依赖 |

Vue、Pinia、持久化插件、Three.js、Vite、Tailwind CSS、Playwright 等直接依赖复核后保留。pnpm 的发布年龄例外仅限刚发布的 vue-i18n 11.7.0 及同批 4 个 `@intlify` 包，满 24 小时后可删除，未关闭冻结安装或严格 peer 检查。

**本地验证（2026-12-27）**：在上述 Node/pnpm 版本下，从无 `node_modules` 状态通过冻结安装和严格 peer 检查，复跑锁文件未变；在空浏览器目录成功下载 Chromium v1260。`pnpm lint` 为 0 错误、11 条原有 JSDoc 警告，`pnpm build` 通过。`CI=1 pnpm test` **27 项全部通过**，原 23 项不变且未更新截图；新增 4 项分别覆盖 dev 和生产预览中的首屏语言、切换和刷新，以及面板、按钮和滚动条样式。新增测试在 Sass 迁移前后均通过。Husky `commit-msg` 放行规范提交、拒绝不规范提交。

**云端验证（2026-12-27）**：[正式 CI](https://github.com/lucyfer81/dotCity/actions/runs/52079815948) 在 `ubuntu-latest`、Node 26.15.1、pnpm 12.31.0 上通过严格冻结安装、lint、Chromium 安装和全部 27 项回归，并成功写入 pnpm store 缓存；成功时跳过失败产物上传。[独立失败演练](https://github.com/lucyfer81/dotCity/actions/runs/52079982396) 的 Playwright 步骤按预期失败，上传步骤成功；下载后核实了 HTML 报告和重试 trace。临时演练分支未合并。

**通过状态：本地和云端均已通过。** 基线分支合并后可进入阶段 4。

**后续调整（2026-12-27）**：为与本机运行环境对齐，当前 Node 支持范围改为 `>=26.13.0 <27`，`.nvmrc` 和 CI 基线改为 26.13.0。Node 26.13.0 本地运行 lint 和完整 27 项回归通过；Node 26.15.1 的上述本地及云端结果保留为历史记录。CI 通过 `.nvmrc` 读取新基线，云端结果需在后续工作流运行后确认。

### 阶段 4：玩法开发（按序）

1. **#38 + 道路连通性**：拆路复检 + 建筑产出与邻路挂钩（bug 修复即玩法地基；规则先定再写，见 3.1）
2. **#14 事件系统**：随机事件卡，与现有设施强耦合。设计时把现有 `outputFactor` 字段定为事件的统一作用点，给第 5 项的动态经济预留接口
3. **移动端交互补完**：阶段 2.5 已合入侧栏/详情的双布局与浮动按钮抽屉；这里补 (a) `TopBar` / `DashboardFooter` / `GuideModal` 的移动端布局（参考 `git show 2ab2ad8:src/components/<文件>`，须保留桌面分支、i18n、音量滑块、地图入口），(b) hover 驱动的建筑预览/高亮改为两步点选，(c) `GameCanvas.vue` 的 `<canvas>` 加 `touch-action: none`（iOS 忽略 `user-scalable=no`），(d) `OrbitControls` 触摸手势与 UI 层冲突，(e) 自托管 Orbitron（已于 2026-12-27 部署时提前完成：Orbitron v35 latin woff2 约 12KB 自托管至 `/fonts/`，`index.html` 移除 Google Fonts 并 preload；ZCOOL 黄油体经查全项目无引用，直接移除；防回归见 `tests/fonts-check.spec.js`）
4. **视觉三件套**：Bloom 后期处理链（当前最大空白，卡通风格提升最明显）→ 昼夜循环（`gameDay` 接太阳角度）→ #25 风电样条线。Bloom 两个已知坑：renderer 用了 `alpha: true` + `setClearColor(0)` 透明背景，`EffectComposer` 默认 render target 不保留 alpha，需自建带 alpha 的 `WebGLRenderTarget`；5 个自定义 shader 都 `#include <tonemapping_fragment>` / `<colorspace_fragment>`，接入后期链后须交给 `OutputPass`，否则双重 tone mapping
5. **#12** 动态经济与失败条件

### 阶段 5：内部优化（闲时）

- **#19 Pinia store 分层**：与 Pinia 升级分开。等道路与事件落地、状态职责边界更清楚后，再按实际维护痛点决定如何拆；不作为阶段 4 的前置条件。

## 6. 决策依据

**为什么现在先收尾再开发**：原先反对的是在缺少回归测试时把所有迁移一次做完。阶段 0～3 已分层落地，现在能用现有测试小批验证。先稳定 Pinia 与存档行为，再改道路、事件和经济，有利于区分依赖回归和玩法变更；阶段 3.6 只以最新的兼容稳定版为目标，不追全部传递依赖；若迁移超出范围，记录阻塞并重新审阅，不跳过验收。

**为什么不"先做完功能再升级"**：视觉（shader/阴影）是最依赖新栈的一项，先做必返工；three 拖着不升会让后续每个视觉功能放大迁移 diff。

**为什么移动端样式反而要在 Tailwind 4 之前按文件提前取入（非 cherry-pick）**：这条是上一条的例外。"先升级再写"适用于从零写的样式；mobile-style 是现成的 Tailwind 3 代码且与基线同源，先合进来让升级工具连它一起转换，只做一次；先升 Tailwind 再合，23 个文件已被工具重写 class 名，取入退化为手工重做（阶段 2.5 实际只取入 3 个 Vue 文件，TopBar / DashboardFooter / GuideModal 留到阶段 4 在 Tailwind 4 上直接写）。它的改动几乎全在样式层（见 3.2），所以"样式层等升级"的原则本身没破——破的是时机。

**玩法规则可以先定**：阶段 3.5 期间可以先确认 #38 的断路判定和后果，但不把玩法实现混入升级提交。

## 7. 常用命令备忘

```bash
pnpm install --frozen-lockfile --strict-peer-dependencies # prepare 配置 Husky，postinstall 安装 Chromium
pnpm dev              # 本地开发（--host）
pnpm build            # 构建
pnpm test             # 回归测试，含生产构建与预览验证
pnpm lint:fix         # 代码风格
```

> 提交规范：commitlint 强制 conventional commits（`feat:` / `fix:` / `chore:` …）。

## 8. 文档同步动作（随阶段执行）

文档随代码腐化的风险已发生过一次（PRD 虚标完成状态、开发指南引用不存在的测试命令）。为避免再次发生，各阶段收尾时定向检查并更新受影响文档：

| 时机 | 动作 | 状态 |
| --- | --- | --- |
| 本次 | 修正 `PRD.md` 排行榜状态虚标（【部分已完成】→【未开始】）；`新手开发指南.md` 测试小节标注建设中、技术栈表改为引用 `package.json` | ✅ 已执行（2026-12-26） |
| 本次修订 | `PRD.md` 第 60、86 行"移动端进行中"对本仓库而言是未开始，同属虚标，应改为【未开始】；阶段 2.5 合入后再回写真实进度 | ✅ 已执行（2026-12-27）|
| 阶段 1 | three/cannon 升级后核对 `新手开发指南.md`、`TD.md` 中的引擎与阴影 API 描述 | ✅ 已执行（2026-12-26） |
| 阶段 2 | 更新 `新手开发指南.md` 构建章节（Vite 8、glsl 插件、legacy/partytown/死 loader/幽灵 TS 移除） | ✅ 已执行（2026-12-26） |
| 阶段 2.5 | `PRD.md` 移动端状态回写为实际完成度 | ✅ 已执行（2026-12-27）|
| 阶段 3 | 更新 Tailwind 4 相关描述（CSS-first 配置方式变更）：`新手开发指南.md` 技术栈表、`@apply` 示例补 `@reference`；本文件 §5 补实际执行记录 | ✅ 已执行（2026-12-27） |
| 阶段 3.5 | §5 记录升级结果与暂缓项；`新手开发指南.md` 保留 Node 底线，补齐实际安装与测试命令 | ✅ 已执行（2026-12-27） |
| 阶段 3.6 | §5 记录工具链与验收状态；`新手开发指南.md` 同步 Node、pnpm、原生 CSS 与测试方式 | ✅ 本地与云端验收通过（2026-12-27） |
| 阶段 4 | 新玩法落地后回写 `PRD.md` 功能状态与 `TD.md` 设计实现情况 | 待办 |
