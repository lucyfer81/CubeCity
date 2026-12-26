# Fork 技术栈升级与功能开发路线图

> by: lucyfer81
> 日期: 2026-12-26（同日修订：移动端 cherry-pick 前置到 Tailwind 4 之前；补 glsl 插件连带升级、`resources.js` 死 loader、smoke 加强项）
> 基线: fork 自 hexianWeb/CubeCity @ 0191f51（2025-10-28，上游已停更）

## 1. 背景与结论

上游项目 2025-10 之后停止代码维护，技术栈落后约 14 个月。本路线图基于对依赖版本、上游 39 个 issue 的逐一核查，以及本仓库代码验证，给出**按层穿插**的执行顺序：既不"先全部升级再开发"，也不"先做完功能再升级"。

**核心原则：待办分属不同层，逻辑层的活儿随时可做，样式/渲染层的活儿必须等对应升级完成后再做，否则双倍返工。**

## 2. 技术栈现状盘点

### 2.1 需要升级的依赖

| 依赖 | 当前（锁定） | 最新（2026-12） | 说明 |
| --- | --- | --- | --- |
| `cannon` | 0.6.2 | **已废弃** | 唯一废弃级：原版 2015 年起无维护。迁移到社区 fork `cannon-es@0.20`（API 兼容，含 `text-mesh.js` 用到的 `ConeTwistConstraint`），不选 `rapier`（API 完全不同，本项目物理用量极小不值得）。注意 cannon-es 是 **ESM-only、无 default export**，`import CANNON from 'cannon'` 须改为 `import * as CANNON from 'cannon-es'`。使用点：`src/js/world/physics-world.js`、`text-mesh.js` |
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
| #37 | 建造侧栏价格标签用了电力图标 | `BuildingSidebar.vue:97` 显示 `cost` 却硬编码 `⚡`（应为 `💰`；`BuildingDetail.vue` 映射正确，仅侧栏有问题） | 一行 |
| #38 | 拆除道路后建筑失邻仍正常运转 | `interactor/utils.js:13` `canPlaceBuilding` 建造时校验邻路（风电/公园豁免，`handlers.js:47` 文案佐证），但 `confirmDemolish`（`handlers.js:207`）无联动复检 | 中等，涉及规则设计；**动代码前须先定规则**：拆路后邻建筑是停产、降级还是宽限警告（产品决策） |

注：#38 本质是"半成品规则"，修复它 = 打通"道路连通性"玩法地基，可与新玩法一次完成。

### 3.2 有效的功能请求

| # | 内容 | 备注 |
| --- | --- | --- |
| #14 | 动态事件系统（经济危机、移民潮、能源短缺等） | 作者 roadmap 首位（TD.md） |
| #12 | 动态经济 + 失败条件（连续负债/人口归零/污染爆表） | 同上 |
| #35 + #31 | 移动端适配（呼声最高） | `wendao2004/CubeCity` 的 `mobile-style` 分支**基于 `0191f51`、与本仓库基线完全同源**，仅多 3 个 commit（2026-05-09）、23 个文件；改动几乎全在 `TopBar` / `BuildingSidebar` / `DashboardFooter` / `GuideModal` / `AppLayout.vue` 与 `global.css`，js 仅微调。**可 cherry-pick 而非参考**，但须排除它带进来的 `package-lock.json`（+13930 行）与 `yarn.lock` 重写，并剥离 `AudioManager.vue` 的 uniapp 桥接（`isUniApp` 等）。时机见阶段 2.5 |
| #25 | 风电样条线特效 | 纯视觉增强，项目已有 shader 基础（`src/shaders/`） |
| #19 | Pinia store 分层重构 | 内部工程优化，非用户价值 |

### 3.3 不跟进

- #39 多人在线改造：与单机定位冲突，上游已关闭
- #32 / #41：第三方 fork 推广与致谢
- 其余 30 个已关闭 issue 均在 2025-07~08 活跃期伴随代码修复，最终版已生效

## 4. 分层原则

| 层 | 涉及目录 | 与升级的关系 |
| --- | --- | --- |
| 游戏逻辑层 | `src/stores/`、`src/hooks/`、`src/js/tools/interactor/` | 纯 JS，**不受**框架版本影响，随时可做 |
| 构建层 | `vite.config.js`、插件、lockfile | 升级独立于业务代码 |
| 样式层 | `src/components/*.vue`、Tailwind 配置 | 移动端适配与 Tailwind 4 迁移都重写样式，**强耦合**。项目命中 Tailwind 4 改名/改值的类共 133 处（`rounded` 72、`shadow` 38、`blur` 8、`ring` 4、`outline-none` 2…），升级工具会重写这些文件——所以 **mobile-style 的 cherry-pick 必须在 Tailwind 4 之前进来**；先升再合，23 个文件大面积冲突 |
| 渲染层 | `src/js/renderer.js`、`src/js/world/environment.js`、`src/shaders/` | 样条线/昼夜/Bloom 应写在新 three 上，**强耦合** |
| 状态层 | `src/stores/useGameState.js` | pinia 分层（#19）与 pinia 3→4 升级相邻安排 |

## 5. 执行路线图

```
阶段 0（半天）  建安全网
阶段 1（1 天）  低风险升级 + 顺手 bug
阶段 2（1-2 天）构建层升级
阶段 2.5（半天）合入移动端 cherry-pick（须在 Tailwind 4 之前）
阶段 3（1 天）  样式层升级（连同移动端样式一次转换）
阶段 4（正餐）  玩法开发
阶段 5（闲时）  内部优化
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
- `cannon` → `cannon-es`（API 兼容，但为 ESM-only：`import CANNON from 'cannon'` 改 `import * as CANNON from 'cannon-es'`，否则 dev 模式报 "does not provide an export named 'default'"）
- `three` 0.172 → 0.188：改动集中在 `renderer.js` / `environment.js`，顺带把 `PCFSoftShadowMap` 换成新版 `PCFShadowMap`（阴影质量亦提升）；`road.js` 深度导入改 `THREE.MathUtils.DEG2RAD`；`examples/jsm` 与 `addons` 两种 addons 路径统一为 `three/addons`
- 每项独立 commit，每步跑阶段 0 的 smoke（含 warn 断言与截图）

### 阶段 2：构建层升级（1-2 天）

- Vite 5 → 8 直升（Vite 8 本身即 Rolldown，**不再需要 `rolldown-vite` 过渡**，那只会多一个变更面）+ `@vitejs/plugin-vue` 5→6
- **`vite-plugin-glsl` 1.3.1 → 1.6.4 连带升级**，否则卡在 peer 声明上
- `vite.config.js` 的 `__dirname` 改 `import.meta.dirname`（ESM 配置更规范，Node ≥20.11）
- 顺手清理：砍 legacy 插件 + 收紧 browserslist、删 partytown、删幽灵 typescript、`"vue"` 版本 spec 修正、**精简 `resources.js` 死 loader**（只留 GLTF + CubeTexture + Texture）

### 阶段 2.5：合入移动端适配（半天，须在 Tailwind 4 之前）

- `git cherry-pick -n` wendao2004/CubeCity `mobile-style` 的 3 个 commit（按序 `329bd04` → `bdb99c9` → `2ab2ad8`，均基于 `0191f51`，与本仓库无分叉）
- 落地前清理：删掉它带进来的 `package-lock.json`（+13930 行）与 `yarn.lock` 改动（本项目定 pnpm）；剥离 `AudioManager.vue` 的 uniapp 桥接（`isUniApp`、uniapp 音频上下文），只保留浏览器路径
- `renderer.js` / `camera.js` / `resources.js` 等几处 js 改动若与阶段 1/2 冲突，取本仓库版本，按需从 mobile 侧补触屏相关逻辑
- 跑 smoke 确认桌面端不回退。此时触屏只有 `imouse.js` 的 touchstart/touchmove 坐标映射，hover 驱动的建筑预览/高亮在触屏仍缺，两步点选交互留到阶段 4

### 阶段 3：样式层升级（1 天）

- Tailwind 3 → 4：用官方迁移工具 `npx @tailwindcss/upgrade`（4.3.5）自动完成——133 处改名/改值类、`@tailwind` 指令 → `@import "tailwindcss"`、`darkMode: 'class'` → `@custom-variant`、`prettier-plugin-tailwindcss` 0.6 → 0.8 一并处理；**连同阶段 2.5 合入的移动端样式一次转换**，这就是把它前置的原因
- 手工收尾：`tailwind.config.cjs` 中引用 CSS 变量的颜色（`primary` / `secondary` / `tertiary` / `accent-primary`）迁到 `@theme inline`；删除 `postcss.config.cjs` 中的 `tailwindcss/nesting` 与 `autoprefixer`（v4 内置）
- 注意 v4 浏览器底线为 Safari 16.4+ / Chrome 111+ / Firefox 128+，若移动端目标含更旧 iOS 需在此时决策

### 阶段 4：玩法开发（正餐，按序）

1. **#38 + 道路连通性**：拆路复检 + 建筑产出与邻路挂钩（bug 修复即玩法地基；规则先定再写，见 3.1）
2. **#14 事件系统**：随机事件卡，与现有设施强耦合。设计时把现有 `outputFactor` 字段定为事件的统一作用点，给第 5 项的动态经济预留接口
3. **移动端交互补完**：阶段 2.5 已合入布局样式，这里补触屏交互——hover 驱动的建筑预览/高亮改为两步点选（首次点选显示预览，再次点确认），检查 `OrbitControls` 触摸手势与 UI 层的冲突
4. **视觉三件套**：Bloom 后期处理链（当前最大空白，卡通风格提升最明显）→ 昼夜循环（`gameDay` 接太阳角度）→ #25 风电样条线。Bloom 两个已知坑：renderer 用了 `alpha: true` + `setClearColor(0)` 透明背景，`EffectComposer` 默认 render target 不保留 alpha，需自建带 alpha 的 `WebGLRenderTarget`；5 个自定义 shader 都 `#include <tonemapping_fragment>` / `<colorspace_fragment>`，接入后期链后须交给 `OutputPass`，否则双重 tone mapping
5. **#12** 动态经济与失败条件

### 阶段 5：内部优化（闲时）

- #19 pinia store 分层（与 pinia 3→4 升级同批；Pinia 4 必需 peer 为 `@vue/devtools-api ^8.2.1`，`pinia-plugin-persistedstate@4.4.1` peer 已是 `pinia >=3.0.0` 不用动）
- sass 2.x（源码无 `@import`，`index.scss` 只用变量与嵌套，零风险）、Playwright、eslint 10 / @antfu config 10 小步跟进

## 6. 决策依据

**为什么不"先全升级再开发"**：纯升级 4-5 天无任何玩家可见价值，动力容易断；无测试网情况下大爆炸式升级排查面太大，拆成阶段 1/2/3 三个独立变更，坏了知道是谁的锅。

**为什么不"先做完功能再升级"**：视觉（shader/阴影）是最依赖新栈的一项，先做必返工；three 拖着不升会让后续每个视觉功能放大迁移 diff。

**为什么移动端 cherry-pick 反而放在 Tailwind 4 之前**：这条是上一条的例外。"先升级再写"适用于从零写的样式；mobile-style 是现成的 Tailwind 3 代码且与基线同源，先合进来让升级工具连它一起转换，只做一次；先升 Tailwind 再合，23 个文件已被工具重写 class 名，cherry-pick 退化为手工重做。它的改动几乎全在样式层（见 3.2），所以"样式层等升级"的原则本身没破——破的是时机。

**例外通道**：#37 / #38 / #14 属于逻辑层，不受升级影响，等不及阶段 4 可提前插入阶段 1 之后做。

## 7. 常用命令备忘

```bash
pnpm install          # 安装依赖（postinstall 会跑 husky & playwright install）
pnpm dev              # 本地开发（--host）
pnpm build            # 构建
npx playwright test   # smoke / 回归（阶段 0 落地后）
pnpm lint:fix         # 代码风格
```

> 提交规范：commitlint 强制 conventional commits（`feat:` / `fix:` / `chore:` …）。

## 8. 文档同步动作（随阶段执行）

文档随代码腐化的风险已发生过一次（PRD 虚标完成状态、开发指南引用不存在的测试命令）。为避免再次发生，各阶段收尾时定向检查并更新受影响文档：

| 时机 | 动作 | 状态 |
| --- | --- | --- |
| 本次 | 修正 `PRD.md` 排行榜状态虚标（【部分已完成】→【未开始】）；`新手开发指南.md` 测试小节标注建设中、技术栈表改为引用 `package.json` | ✅ 已执行（2026-12-26） |
| 本次修订 | `PRD.md` 第 60、86 行"移动端进行中"对本仓库而言是未开始，同属虚标，应改为【未开始】；阶段 2.5 合入后再回写真实进度 | 待办 |
| 阶段 1 | three/cannon 升级后核对 `新手开发指南.md`、`TD.md` 中的引擎与阴影 API 描述 | ✅ 已执行（2026-12-26） |
| 阶段 2 | 更新 `新手开发指南.md` 构建章节（Vite 8、glsl 插件、legacy/partytown/死 loader/幽灵 TS 移除） | ✅ 已执行（2026-12-26） |
| 阶段 2.5 | `PRD.md` 移动端状态回写为实际完成度 | 待办 |
| 阶段 3 | 更新 Tailwind 4 相关描述（CSS-first 配置方式变更） | 待办 |
| 阶段 4 | 新玩法落地后回写 `PRD.md` 功能状态与 `TD.md` 设计实现情况 | 待办 |
