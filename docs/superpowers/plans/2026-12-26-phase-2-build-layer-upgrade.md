# 阶段 2：构建层升级实施计划

> **For agentic workers:** This document is a plan, not authorization to execute or commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把构建工具链从 Vite 5 升到 Vite 8（Rolldown），连带升级 `@vitejs/plugin-vue` 与 `vite-plugin-glsl`，并清掉构建配置与依赖里的模板遗留（legacy、partytown、`__dirname`、幽灵 `typescript`、裸 `vue` 版本）和 `resources.js` 的死 loader，全程在阶段 0 smoke（dev + 新增的生产构建 smoke）保护下逐项可回滚。

**Architecture:** 六个互相独立的任务，每个任务一个 commit。顺序受一条硬约束支配：`@vitejs/plugin-legacy@5` 在 Vite 8 下不可用（官方迁移指南明确"不再支持转 ES5"，其 peer 也只声明到 `^5`），所以砍 legacy 必须先于升 Vite；其余清理项与 Vite 版本无关，放在升级之后，保证升级提交面对的是一棵干净的源码树。验证分三层：源码/配置约束测试（`tests/phase2.spec.js`）、既有 dev smoke、新增生产构建 smoke（`tests/preview.spec.js`，对 `pnpm build` 产物经 `vite preview` 重跑同一条功能路径）。

**Tech Stack:** Vite 8.4.6（Rolldown 1.6 + Oxc，CSS 压缩为 Lightning CSS）、@vitejs/plugin-vue 6.1.2、vite-plugin-glsl 1.6.4、Playwright 1.49、pnpm 10、Node ≥20.19。

**Spec:** `docs/ROADMAP.md`（§2.1 的 `vite` 行、§2.3 第 4–7 条、§5 阶段 2、§8 阶段 2 行）

## 文件结构

- `vite.config.js`：Task 1 删 legacy；Task 2 删 partytown 并改用 `import.meta.dirname`，并给出最终全文。
- `.browserslistrc`：Task 1 收紧为与 Vite 8 默认目标一致的五条版本底线。
- `package.json` / `pnpm-lock.yaml`：Task 1、2、3、5 的依赖增删与版本修正。
- `playwright.config.js`：Task 3 新增 `preview-chromium` 项目与第二个 `webServer`（生产构建 + `vite preview`）。
- `tests/helpers.js`（新建）：从 `tests/smoke.spec.js` 原样移出的 smoke 辅助函数与 console 白名单，供 dev / preview 两个 smoke 共用。
- `tests/preview.spec.js`（新建）：生产构建 smoke（功能路径 + Tailwind 生效断言 + console 断言）。
- `tests/phase2.spec.js`（新建）：阶段 2 的源码/配置约束测试与 glsl `#include` 解析测试，随各任务追加。
- `tests/smoke.spec.js`：Task 3 只删除被移出的定义并改为从 `./helpers.js` 导入，断言不变。
- `src/js/utils/resources.js`：Task 4 只保留 GLTF / Texture / CubeTexture 三种 loader 及对应分支，其余均为删除。
- `src/js/sources.js`：Task 4 同步文件头注释里的支持类型清单。
- `docs/新手开发指南.md`、`docs/ROADMAP.md`：Task 6 文档同步。

## Global Constraints

- 范围只做阶段 2：不升级 Tailwind / pinia / sass / Playwright / ESLint（阶段 3、5），不做移动端 cherry-pick（阶段 2.5），不改 `src/` 业务逻辑（仅 Task 4 的 `resources.js`、`sources.js`），不改 `.github/workflows/ci.yml`，不新增 `engines` 字段。
- 分支/工作区：不使用 git worktree。前置条件是阶段 1 的 4 个提交（`bdad87c`..`0ad4bb8`）已合入 `main`（撰写时它们仍在 `chore/phase-1-upgrades` 上未合并）；从合入后的 `main` 新建分支 `chore/phase-2-build-upgrade` 执行。未获授权不提交。
- 每项独立 commit，遵循 commitlint 的 conventional commits；依赖只维护 `pnpm-lock.yaml`，不得产生 `yarn.lock` / `package-lock.json`。
- 版本精确值（2026-12-26 在 registry 核实的 `latest`）：`vite@^8.4.6`、`@vitejs/plugin-vue@^6.1.2`、`vite-plugin-glsl@^1.6.4`；新增 devDependency `@types/node`（命令用 `@^22.12.0`，pnpm 会写入解析到的最新 22.x，撰写时为 `^22.20.8`）。移除 `@vitejs/plugin-legacy`、`@builder.io/partytown`、`typescript`。`vue` 由 `"3"` 改为 `"^3.5.17"`（保持锁定解析版本 3.5.17 不变，不夹带升级）。`@vitejs/plugin-vue` 留在 `dependencies`，不挪位置。
- 运行环境：Vite 8 的 engines 为 `^20.19.0 || >=22.12.0`，`import.meta.dirname` 需 Node ≥20.11；本机 v26.13.0、CI 的 Node 22 均满足。
- 浏览器底线：`.browserslistrc` 全文即 `chrome >= 111`、`edge >= 111`、`firefox >= 114`、`safari >= 16.4`、`ios_saf >= 16.4`（与 Vite 8 默认 `build.target` = `baseline-widely-available` 一致）。不显式写 `build.target`，沿用默认。
- `resources.js` 清理后只支持 `gltfModel` / `texture` / `cubeTexture` 三种 `type` 及 `GLTFLoader` / `THREE.TextureLoader` / `THREE.CubeTextureLoader` 三个 loader；改动限于删除，不新增 `default` 分支或其他行为（减少与阶段 2.5 cherry-pick 的冲突面）。
- 每个任务收尾跑 `pnpm test`（dev smoke + phase1 + phase2 + 生产 smoke）、`pnpm lint`、`pnpm build`，三者均 exit 0。
- 白名单与基线：不得扩充 `KNOWN_ISSUE_PATTERNS`（唯一例外见 Task 3 Step 7）；阶段 2 任何任务都不得用 `--update-snapshots` 更新 `tests/smoke.spec.js-snapshots/city-canvas-chromium-linux.png`——本阶段不改变渲染结果，截图不一致即回归。
- `pnpm install` 的 peer 警告基线：当前仅有一条存量警告（`eslint-plugin-sonarjs` 对 eslint 的范围）。各任务完成后不得残留其他条目。
- pnpm 已知行为（已在仓库副本上用 `--lockfile-only` 模拟验证，执行者不必再查）：`typescript@5.8.3` 在移除直接依赖后仍会作为 ESLint 链上 `cosmiconfig-typescript-loader` 等包的 peer 留在 lockfile，属预期，不要断言它消失；`rollup` / `esbuild` 则按 Task 3 Step 4 的安装顺序可完全清出 lockfile。

## Review Focus

- 某个 `.glb` 实际用了 Draco 或 KTX2 压缩 → 删掉 decoder 接线后模型加载失败、画面缺建筑。合理预期：清理前先证明全部模型都没用这两个扩展 → Task 4 Step 2 的前提检查，加上 dev / preview smoke 的建造与截图。
- `sources.js` 里的某个 `type` 在精简后没有对应加载分支 → `// No default` 使加载屏永久挂起且没有任何报错。合理预期：类型集合与加载分支一一对应 → Task 4 Step 1 的类型集合测试。
- Rolldown 产物里循环依赖（`experience.js` 与各模块之间）的求值顺序、Oxc 压缩结果与 dev 不同 → dev 正常、生产白屏。合理预期：生产包能走通同一条"打开 → 建造 → 刷新恢复"路径且 console 干净 → Task 3 Step 2 的 `tests/preview.spec.js`。
- Vite 8 把 CSS 压缩器换成 Lightning CSS，而 Tailwind 3 全靠 `postcss.config.cjs` → 样式管线失效时 UI 无样式，但既有 smoke 只截 canvas、不查 UI，照样绿。合理预期：Tailwind 工具类在生产包里计算样式正确 → Task 3 Step 2 的 `toHaveCSS` 断言。
- `vite-plugin-glsl` 升级后 `#include` 相对路径解析失效，而运行时引用的 3 个 shader 都不含自定义 `#include` → 既有 smoke 覆盖不到。合理预期：唯一使用该特性的 `halftone/fragment.glsl` 被 dev server 转换后 include 已内联、three 运行时 chunk 原样保留 → Task 3 Step 3 的 glsl 测试。

---

### Task 1: 移除 plugin-legacy 并收紧 browserslist

**Files:**
- Modify: `package.json:28`、`pnpm-lock.yaml`
- Modify: `vite.config.js:4`、`vite.config.js:20`
- Modify: `.browserslistrc:1-3`
- Test: `tests/phase2.spec.js`（新建）

**Interfaces:**
- Consumes: 阶段 0 的 `pnpm test` / `pnpm build` 脚本。
- Produces: `tests/phase2.spec.js` 的导入头与辅助函数 `read(path)`、`allDependencies()`，后续任务在同一文件追加测试；此时 `vite.config.js` 仍含 partytown（Task 2 处理）。

- [ ] **Step 1: 写失败测试**

新建 `tests/phase2.spec.js`：

```js
import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

function read(path) {
  return readFileSync(path, 'utf8')
}
function allDependencies() {
  const pkg = JSON.parse(read('package.json'))
  return { ...pkg.dependencies, ...pkg.devDependencies }
}

test('构建不再包含 legacy 插件，浏览器底线与 Vite 8 默认目标一致', () => {
  expect(allDependencies()).not.toHaveProperty('@vitejs/plugin-legacy')
  expect(read('vite.config.js')).not.toMatch(/plugin-legacy|legacy\(/)

  const browserslist = read('.browserslistrc')
  for (const floor of ['chrome >= 111', 'edge >= 111', 'firefox >= 114', 'safari >= 16.4', 'ios_saf >= 16.4'])
    expect(browserslist).toContain(floor)
  expect(browserslist).not.toMatch(/last \d+ versions|>\s*0\.\d+%/)
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test -- tests/phase2.spec.js`
Expected: FAIL（`package.json` 仍有 `@vitejs/plugin-legacy`；`.browserslistrc` 仍是 `last 3 versions` 等三条）

- [ ] **Step 3: 确认前提（现有构建含 legacy 产物）**

Run: `pnpm build && ls dist/assets | grep -Ei 'legacy|polyfills'`
Expected: 列出 `index-legacy-*.js` 与 `polyfills-legacy-*.js`

- [ ] **Step 4: 移除依赖与插件**

Run: `pnpm remove @vitejs/plugin-legacy`
Expected: `package.json` 的 `dependencies` 不再有该行；`pnpm-lock.yaml` 同步变化。

`vite.config.js`：删除第 4 行 `import legacy from '@vitejs/plugin-legacy'` 与第 20 行 `legacy(),`。

- [ ] **Step 5: 收紧 browserslist**

`.browserslistrc` 全文替换为：

```
# 与 Vite 8 默认 build.target（baseline-widely-available，2026-01 基线）对齐
chrome >= 111
edge >= 111
firefox >= 114
safari >= 16.4
ios_saf >= 16.4
```

- [ ] **Step 6: 运行测试确认通过，并查看解析结果**

Run: `pnpm test -- tests/phase2.spec.js`
Expected: PASS（1 passed）

Run: `node -e "const b=require(require.resolve('browserslist',{paths:[require.resolve('autoprefixer')]}));console.log(b().join('\n'))"`
Expected: 只出现 `chrome` / `edge` / `firefox` / `safari` / `ios_saf` 五族，最低版本分别为 111 / 111 / 114 / 16.4 / 16.4；不再有 `and_qq`、`and_uc`、`android`、`op_mini` 等条目（stderr 打印的 caniuse 数据过期提示可忽略）。

- [ ] **Step 7: 验证产物与全量回归**

Run: `pnpm build && ls dist/assets | grep -Ei 'legacy|polyfills'`
Expected: grep 无输出。

Run: `grep -c nomodule dist/index.html`
Expected: 输出 `0`。

Run: `pnpm test && pnpm lint`
Expected: 两者均 exit 0；共 7 passed（smoke 1 + phase1 5 + phase2 1）；dev smoke 截图不变。

- [ ] **Step 8 (仅获授权后): Commit**

```bash
git add package.json pnpm-lock.yaml vite.config.js .browserslistrc tests/phase2.spec.js
git commit -m "chore(build): 移除 plugin-legacy 并收紧 browserslist"
```

---

### Task 2: 移除 partytown 并改用 import.meta.dirname

**Files:**
- Modify: `package.json:43`、`pnpm-lock.yaml`
- Modify: `vite.config.js`（全文见 Step 3）
- Test: `tests/phase2.spec.js`（追加）

**Interfaces:**
- Consumes: Task 1 的 `allDependencies()`、`read()`。
- Produces: `vite.config.js` 最终形态（插件仅 `vue()`、`glsl()`；`@` 别名经 `import.meta.dirname` 解析），Task 3 起不再改此文件。

- [ ] **Step 1: 写失败测试**

在 `tests/phase2.spec.js` 末尾追加：

```js
test('vite.config.js 不含 partytown，也不依赖 __dirname', () => {
  expect(allDependencies()).not.toHaveProperty('@builder.io/partytown')
  const config = read('vite.config.js')
  expect(config).not.toMatch(/partytown|__dirname/)
  expect(config).toContain('import.meta.dirname')
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test -- tests/phase2.spec.js -g partytown`
Expected: FAIL（`vite.config.js` 仍有 partytown 插件与两处 `__dirname`）

- [ ] **Step 3: 移除依赖并改写配置**

Run: `pnpm remove @builder.io/partytown`
Expected: `package.json` 的 `devDependencies` 不再有该行。

将 `vite.config.js` 全文替换为：

```js
import path from 'node:path'

import vue from '@vitejs/plugin-vue'
import glsl from 'vite-plugin-glsl'

import _config from './_config'

const HOST = _config.server.host
const PORT = _config.server.port

export default {
  server: {
    host: HOST,
    port: PORT,
  },
  plugins: [
    vue(),
    glsl(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm test -- tests/phase2.spec.js`
Expected: PASS（2 passed）

- [ ] **Step 5: 验证产物与全量回归**

Run: `pnpm build && test ! -d dist/~partytown`
Expected: exit 0（`dist/` 下不再生成 `~partytown`）。

Run: `pnpm test && pnpm lint`
Expected: 两者均 exit 0；共 8 passed。`@` 别名的正确性由 smoke 覆盖——`src/js/experience.js`、`src/js/components/tiles/building.js` 等 21 个文件经 `@/` 导入模块，别名解析错误时页面无法启动。

- [ ] **Step 6 (仅获授权后): Commit**

```bash
git add package.json pnpm-lock.yaml vite.config.js tests/phase2.spec.js
git commit -m "chore(build): 移除 partytown 并改用 import.meta.dirname"
```

---

### Task 3: Vite 5 → 8（含 plugin-vue 6、vite-plugin-glsl 1.6）与生产构建 smoke

**Files:**
- Modify: `package.json:29`、`:66-67`、`pnpm-lock.yaml`
- Modify: `playwright.config.js:33-47`
- Create: `tests/helpers.js`、`tests/preview.spec.js`
- Modify: `tests/smoke.spec.js:1`、`:15-56`（仅移出定义）
- Test: `tests/phase2.spec.js`（追加 2 个）

**Interfaces:**
- Consumes: `tests/smoke.spec.js` 第 15–55 行的 `PLACE_TILE`、`KNOWN_ISSUE_PATTERNS`、`unknownIssues`、`getTile`、`placeBuilding`（签名不变）。
- Produces: `tests/helpers.js` 导出 `{ PLACE_TILE, KNOWN_ISSUE_PATTERNS, unknownIssues, getTile, placeBuilding }`；Playwright 项目 `preview-chromium`（`baseURL` 为 `http://localhost:4173`，只跑 `preview.spec.js`）；`webServer` 第二项（`pnpm build && pnpm preview --port 4173 --strictPort`）。此后 `pnpm test` 即覆盖生产构建，CI 无需改动。

**说明（已核对、无需配置迁移的破坏性变更，执行者不必再查）:**
- Vite 6/7/8 迁移指南中与本仓库相关的只有：Sass 改用 modern API（`src/scss/*.scss` 只用变量与嵌套，无 `@import`、无除法）；`json.stringify` 默认 `'auto'`（仅影响 i18n JSON 的序列化形式）。`css.transformer` 默认仍是 `'postcss'`，`postcss.config.cjs` 照常生效，变的只是压缩器。
- `@vitejs/plugin-vue` 6 的破坏性变更只有"移除 CJS 构建"与"`include`/`exclude` 移出 options"，本项目以 ESM 加载配置且调用的是 `vue()`，均不涉及。
- `vite-plugin-glsl@1.6.4` 的 `esbuild` / `@rollup/pluginutils` 是可选 peer，且源码在检测到 `Vite.transformWithOxc` 时走 Oxc 路径，Vite 8 下两者都不会被用到。
- 按 spec 直升，不经过 `rolldown-vite` 过渡包。

- [ ] **Step 1: 抽出 smoke 辅助函数（纯移动，不改行为）**

把 `tests/smoke.spec.js` 第 15–56 行（`PLACE_TILE`、白名单注释与 `KNOWN_ISSUE_PATTERNS`、`unknownIssues`、`getTile`、`placeBuilding`，以及其后的空行）剪切到新文件 `tests/helpers.js`，每个声明前加 `export`，内容一字不改；原第 14 行的空行保留，作为导入与文档注释之间的分隔。`smoke.spec.js` 在 `@playwright/test` 导入之后空一行，加上 `import { getTile, PLACE_TILE, placeBuilding, unknownIssues } from './helpers.js'`（命名导入按 antfu 的 `sort-named-imports` 规则排序，`preview.spec.js` 同）。

Run: `pnpm test -- tests/smoke.spec.js && pnpm lint`
Expected: 1 passed（与移出前一致），lint exit 0。

- [ ] **Step 2: 加生产构建 smoke，并在 Vite 5 上先立基线**

`playwright.config.js`：`projects` 改为两项，`webServer` 改为数组（文件其余部分不变）：

```js
  projects: [
    {
      name: 'chromium',
      testIgnore: /preview\.spec\.js/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      /* 生产构建 smoke：只跑 preview.spec.js，指向 vite preview */
      name: 'preview-chromium',
      testMatch: /preview\.spec\.js/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' },
    },
  ],

  /* chromium 项目用 dev server；preview-chromium 项目每次先构建再预览，不复用已有服务 */
  webServer: [
    {
      command: 'pnpm dev',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
    },
    {
      command: 'pnpm build && pnpm preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 180 * 1000,
    },
  ],
```

新建 `tests/preview.spec.js`：

```js
import { expect, test } from '@playwright/test'

import { getTile, PLACE_TILE, placeBuilding, unknownIssues } from './helpers.js'

/**
 * 生产构建 smoke（阶段 2）
 * Rolldown 的产物只在生产构建下运行：循环依赖求值顺序、Oxc 压缩、Lightning CSS 压缩
 * 这三类差异 dev server 暴露不出来，所以对 `pnpm build` 产物重跑与 dev smoke 相同的功能路径。
 * 不做截图断言：渲染基线由 dev smoke（tests/smoke.spec.js）单点维护。
 */
test('生产构建：打开页面 → 建造建筑 → 刷新后存档恢复，且 Tailwind 样式生效', async ({ page }) => {
  const issues = []
  const onConsole = (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      issues.push(`[console.${msg.type()}] ${msg.text()}`)
  }
  const onPageError = err => issues.push(`[pageerror] ${err.message}`)
  page.on('console', onConsole)
  page.on('pageerror', onPageError)

  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
  await page.goto('/')

  const canvas = page.locator('canvas').first()
  await expect(canvas).toBeVisible()
  await expect(page.getByText('HeXian City')).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(2000)

  // Tailwind 3 经 postcss.config.cjs 生成、再由 Lightning CSS 压缩后，工具类仍是正确的计算样式
  await expect(page.locator('.building-card-industrial .text-industrial-yellow').first())
    .toHaveCSS('color', 'rgb(255, 184, 0)')

  await placeBuilding(page)
  expect((await getTile(page)).building).toBe(PLACE_TILE.building)
  await page.reload()
  expect((await getTile(page)).building).toBe(PLACE_TILE.building)

  const continueButton = page.getByRole('button', { name: /Continue Last Game/i })
  await expect(continueButton).toBeVisible()
  await continueButton.click()
  await expect(continueButton).toBeHidden()
  await page.waitForTimeout(2000)

  expect(unknownIssues(issues)).toEqual([])
})
```

Run: `pnpm test -- --project=preview-chromium`
Expected: PASS（1 passed）。此时仍是 Vite 5，本步只立基线。若在 Vite 5 上就失败，说明生产构建存在存量缺陷，停下并回报，不要进入升级。

- [ ] **Step 3: 写失败测试**

在 `tests/phase2.spec.js` 末尾追加：

```js
test('Vite 8 提供 Oxc 转换 API（vite-plugin-glsl 1.6 在 Vite 8 下的执行路径）', async () => {
  const vite = await import('vite')
  expect(vite.version).toMatch(/^8\./)
  expect(typeof vite.transformWithOxc).toBe('function')
})

test('vite-plugin-glsl 解析 shader 的 #include 并保留 three 运行时 chunk', async ({ request }) => {
  // halftone/fragment.glsl 是唯一使用自定义 #include 的 shader，且未被任何 JS 引用，
  // 需直接向 dev server 请求转换结果（?import 让 Vite 走模块转换，否则原样返回静态文件）
  const response = await request.get('/src/shaders/halftone/fragment.glsl?import')
  expect(response.ok()).toBe(true)
  const module = await response.text()
  expect(module).toContain('vec3 ambientLight(vec3 lightColor, float lightIntensity)')
  expect(module).toContain('vec3 directionalLight(vec3 lightColor, float lightIntensity, vec3 normal')
  expect(module).not.toContain('#include ../includes/')
  expect(module).toContain('#include <tonemapping_fragment>')
})
```

Run: `pnpm test -- tests/phase2.spec.js`
Expected: 3 passed、1 failed——`Vite 8 提供 Oxc 转换 API` FAIL（`vite.version` 为 `5.4.11`、`transformWithOxc` 为 `undefined`）；glsl 测试在 1.3.1 上已通过，作为基线保留。

- [ ] **Step 4: 升级依赖**

Run: `pnpm remove vite-plugin-glsl`
Run: `pnpm add vite@^8.4.6 @vitejs/plugin-vue@^6.1.2 vite-plugin-glsl@^1.6.4`
Run: `pnpm add -D @types/node@^22.12.0 && rm -rf node_modules/.vite`
Expected: `package.json` 中 `"vite": "^8.4.6"`、`"@vitejs/plugin-vue": "^6.1.2"`（仍在 `dependencies`）、`"vite-plugin-glsl": "^1.6.4"`、`"@types/node": "^22.20.8"`（`devDependencies`，以实际解析到的最新 22.x 为准）。第二条命令的输出会多一条 `vite 8.4.6 ✕ unmet peer @types/node@...: found 22.10.2`，执行第三条后消失；三条命令其余的 peer 警告只有存量的一条 `eslint-plugin-sonarjs`。

执行者需知：必须先 remove 再 add 旧版 glsl——pnpm 增量更新会把 1.3.1 带进来的 `@rollup/pluginutils` → `rollup` 当作 1.6.4 可选 peer 的既有解析保留在 lockfile（`--force`、`--resolution-only`、`dedupe` 都清不掉），按此顺序安装则不会。`@types/node` 用于满足 Vite 8 新收紧的可选 peer 范围 `^20.19.0 || >=22.12.0`。

- [ ] **Step 5: 确认升级落地**

Run: `node -p "require('vite/package.json').version"`
Expected: `8.4.6`

Run: `grep -nE "^  '?(esbuild|rollup|@rollup/[a-z-]+)@" pnpm-lock.yaml`
Expected: 无输出（lockfile 中已无 esbuild 与 rollup）。

- [ ] **Step 6: 运行新增测试确认通过**

Run: `pnpm test -- tests/phase2.spec.js`
Expected: PASS（4 passed）

- [ ] **Step 7: 全量回归（dev smoke + 生产 smoke）**

Run: `pnpm test && pnpm lint`
Expected: 全部通过，共 11 passed（smoke 1 + phase1 5 + phase2 4 + preview 1）；lint exit 0。
若 dev smoke 因 console 断言失败：只有文本以 `[vite]` 开头、属于 Vite / Rolldown 自身的开发期提示，才允许作为 `KNOWN_ISSUE_PATTERNS` 的第 4 条精确加入 `tests/helpers.js`；其余告警一律视为升级引入的回归，先定位修复。截图断言失败同样视为回归，不得更新基线。

- [ ] **Step 8: 查看构建产物（记录用，不设阈值）**

Run: `pnpm build && ls -la dist/assets && ls dist`
Expected: `dist/assets` 下入口 JS（`index-*.js`）与 CSS（`index-*.css`）各一个；`dist/` 下没有 `~partytown`，也没有任何 `legacy` / `polyfill` 文件。把 `ls -la` 的体积记入提交说明，供 Task 4 对比。

- [ ] **Step 9 (仅获授权后): Commit**

```bash
git add package.json pnpm-lock.yaml playwright.config.js tests/helpers.js tests/preview.spec.js tests/smoke.spec.js tests/phase2.spec.js
git commit -m "chore(deps): 升级 Vite 8、plugin-vue 6 与 vite-plugin-glsl 1.6"
```

---

### Task 4: 精简 resources.js 死 loader

**Files:**
- Modify: `src/js/utils/resources.js:2-5`、`:7-12`（导入）、`:16-20`、`:31-36`（构造器）、`:47-54`、`:55-65`（`setLoaders`）、`:97-150`（九个 case）、`:183-207`（`loadVideoTexture`）
- Modify: `src/js/sources.js:5-17`（文件头注释）
- Test: `tests/phase2.spec.js`（追加 1 个）

**Interfaces:**
- Consumes: `src/js/experience.js:43` 的 `new Resources(sources)`，是唯一调用点，不传第二个参数；仓库内没有任何地方引用 `resources.loaders`、`loadVideoTexture` 或 decoder 路径选项（已核对）。音频由 `AudioManager.vue` 用 HTMLAudioElement 播放，不经 `Resources`。
- Produces: `Resources` 构造签名变为 `constructor(sources)`；`this.loaders` 仅含 `gltfLoader`、`textureLoader`、`cubeTextureLoader`；`startLoading` 只处理 `gltfModel` / `texture` / `cubeTexture`；不再导入 `../experience.js`（顺带消除 `experience.js ↔ resources.js` 循环依赖的一侧）。

- [ ] **Step 1: 写失败测试**

在 `tests/phase2.spec.js` 末尾追加：

```js
test('sources.js 用到的资源类型都有加载分支，且 resources.js 不含未使用的加载器', async () => {
  const { default: sources } = await import('../src/js/sources.js')
  const usedTypes = [...new Set(sources.map(source => source.type))].sort()
  expect(usedTypes).toEqual(['cubeTexture', 'gltfModel', 'texture'])

  const resources = read('src/js/utils/resources.js')
  const handledTypes = [...resources.matchAll(/case '([^']+)':/g)].map(match => match[1]).sort()
  expect(handledTypes).toEqual(usedTypes)

  expect(resources).toMatch(/from 'three\/addons\/loaders\/GLTFLoader\.js'/)
  expect(resources).not.toMatch(/loaders\/(?!GLTFLoader\.js)[A-Za-z0-9]+\.js'/)
  expect(resources).not.toMatch(/gstatic\.com|unpkg\.com/)
})
```

- [ ] **Step 2: 确认前提与清理前基线**

Run: `grep -lE "KHR_draco_mesh_compression|KHR_texture_basisu" public/models/*.glb`
Expected: 无输出（35 个 glb 均未使用 Draco / KTX2 扩展，删除 decoder 接线不影响模型加载）。若有输出，停止本任务并回报——该模型需要先解压重导出。

Run: `pnpm build && ls dist/assets | grep -Ei 'draco|basis_transcoder'; grep -lE "THREE\.(FBX|EXR|KTX2|DRACO|HDR|OBJ|SVG)Loader|PreRotation|basis_transcoder|gstatic\.com/draco|unpkg\.com/three" dist/assets/*.js`
Expected: 第一条列出 `draco_decoder-*`、`draco_wasm_wrapper-*`、`basis_transcoder-*`（撰写时共 7 个文件）；第二条命中入口 `dist/assets/index-*.js`。这些字符串只存在于被删的 loader 源码里，three 核心与 `GLTFLoader` 都没有（已核对）。

- [ ] **Step 3: 修改 `resources.js`（只删不加）**

- 导入：删除第 2–5 行与第 7–10 行（DRACO / EXR / FBX / Font / HDR / KTX2 / OBJ / SVG 八个 loader 导入），保留第 1 行与第 6 行 `GLTFLoader`；删除第 12 行 `import Experience from '../experience.js'`。
- 构造器：签名改为 `constructor(sources)`；删除第 19–20 行（`this.experience`、`this.renderer`）与第 31–36 行（其上方空行 + `this.options` 及 gstatic / unpkg 两个远程 decoder 路径）。
- `setLoaders`：删除第 47–54 行里 Font / FBX / Audio / OBJ / HDR / SVG / EXR / KTX2 九个实例化，以及第 55–65 行（空行 + DRACO / KTX2 接线）；保留 `gltfLoader`、`textureLoader`、`cubeTextureLoader`。
- `startLoading`：删除 `font`、`fbxModel`、`audio`、`objModel`、`hdrTexture`、`svg`、`exrTexture`、`video`、`ktx2Texture` 九个 `case`（第 97–150 行），保留 `gltfModel` / `texture` / `cubeTexture` 三个分支与 `// No default`。
- 删除第 183–207 行（`loadVideoTexture` 方法及其上方空行）。

行范围已把相邻空行一并算入，删完后不会留下连续空行或方法末尾的多余空行（`style/no-multiple-empty-lines`、`style/padded-blocks`）。

`src/js/sources.js` 第 5–17 行的类型清单注释替换为：

```js
 * 支持的资源类型 (type) 及其对应的加载器:
 * - gltfModel:   GLTFLoader (加载 .glb 模型)
 * - texture:     TextureLoader (普通图像纹理, 如 jpg, png)
 * - cubeTexture: CubeTextureLoader (立方体贴图, 用于环境映射等)
```

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm test -- tests/phase2.spec.js`
Expected: PASS（5 passed）

- [ ] **Step 5: 验证死 loader 已出 bundle**

Run: `pnpm build && ls dist/assets | grep -Ei 'draco|basis_transcoder'; grep -lE "THREE\.(FBX|EXR|KTX2|DRACO|HDR|OBJ|SVG)Loader|PreRotation|basis_transcoder|gstatic\.com/draco|unpkg\.com/three" dist/assets/*.js`
Expected: 两条 grep 均无输出。对比 Step 2 与 Task 3 Step 8 记录的体积，入口 JS 与 `dist/assets` 总体积明显下降（数字写入提交说明）。

- [ ] **Step 6: 全量回归**

Run: `pnpm test && pnpm lint`
Expected: 全部通过，共 12 passed（smoke 1 + phase1 5 + phase2 5 + preview 1）；dev smoke 截图不变。

- [ ] **Step 7 (仅获授权后): Commit**

```bash
git add src/js/utils/resources.js src/js/sources.js tests/phase2.spec.js
git commit -m "perf(resources): 移除未使用的资源加载器"
```

---

### Task 5: 删除幽灵 typescript 并修正 vue 版本范围

**Files:**
- Modify: `package.json:38`、`:65`、`pnpm-lock.yaml`
- Test: `tests/phase2.spec.js`（追加 1 个）

**Interfaces:**
- Consumes: Task 1 的 `read()`。
- Produces: `package.json` 无 `typescript`；`"vue": "^3.5.17"`。

- [ ] **Step 1: 写失败测试**

在 `tests/phase2.spec.js` 末尾追加：

```js
test('package.json 无幽灵 typescript，vue 使用带补丁位的范围版本', () => {
  const pkg = JSON.parse(read('package.json'))
  expect({ ...pkg.dependencies, ...pkg.devDependencies }).not.toHaveProperty('typescript')
  expect(pkg.dependencies.vue).toMatch(/^\^3\.\d+\.\d+$/)
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test -- tests/phase2.spec.js -g typescript`
Expected: FAIL（`devDependencies` 仍有 `typescript`；`vue` 为裸 `"3"`）

- [ ] **Step 3: 移除依赖并修正版本范围**

Run: `pnpm remove typescript`
Expected: `devDependencies` 不再有 `typescript`。lockfile 里仍留着 `typescript@5.8.3`（ESLint 链上包的 peer），属预期。

把 `package.json:38` 的 `"vue": "3"` 改为 `"vue": "^3.5.17"`，然后 Run: `pnpm install`
Expected: `git diff pnpm-lock.yaml` 中 `specifier` 的变化只有 vue（`'3'` → `^3.5.17`）与 typescript（条目移除）两处，vue 的解析版本仍是 `3.5.17`；peer 警告仍只有存量的一条。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm test -- tests/phase2.spec.js`
Expected: PASS（6 passed）

- [ ] **Step 5: 全量回归**

Run: `pnpm test && pnpm lint`
Expected: 全部通过，共 13 passed；lint exit 0——这同时证明 `@antfu/eslint-config@4.10.1` 不需要本地 `typescript`。

- [ ] **Step 6 (仅获授权后): Commit**

```bash
git add package.json pnpm-lock.yaml tests/phase2.spec.js
git commit -m "chore(deps): 移除幽灵 typescript 并修正 vue 版本范围"
```

---

### Task 6: 阶段 2 文档同步

**Files:**
- Modify: `docs/新手开发指南.md:53`、`:80`、`:107`、`:249`、`:272-277`、`:738-757`
- Modify: `docs/ROADMAP.md:177`

**Interfaces:**
- Consumes: Task 1 的 browserslist、Task 3 的 Vite 8、Task 4 的 loader 清理、Task 5 的 `typescript` 移除。
- Produces: 文档与实际构建配置一致。`docs/TD.md`、`docs/PRD.md`、`README.md` 均无 Vite / loader / legacy 描述（已核对），不需改动。

- [ ] **Step 1: 更新环境要求与开发服务器地址**

`docs/新手开发指南.md:80`：`- **Node.js**: >= 18.0.0` 改为 `- **Node.js**: >= 20.19（Node 22 需 >= 22.12，Vite 8 的 engines 要求）`。

`docs/新手开发指南.md:107`：`访问 \`http://localhost:5173\` 查看项目。` 改为 `访问 \`http://localhost:3000\` 查看项目（端口见根目录 \`_config.js\`）。`

- [ ] **Step 2: 更新技术表与资源加载说明**

`docs/新手开发指南.md:53`：`| **Vite** | 构建工具和开发服务器 |` 改为 `| **Vite** | 构建工具和开发服务器（Vite 8：Rolldown 打包、Oxc 转换与压缩；\`.glsl\` 由 \`vite-plugin-glsl\` 编译为字符串模块并解析 \`#include\`） |`。

`docs/新手开发指南.md:249`（"资源加载"代码块的结束围栏之后）新增一行：

```markdown
> `src/js/utils/resources.js` 只支持 `gltfModel`、`texture`、`cubeTexture` 三种资源类型；其他格式的 loader（FBX / OBJ / EXR / HDR / SVG / Font / DRACO / KTX2）已移除，需要时自行引入。
```

- [ ] **Step 3: 更新代码风格小节标题**

`docs/新手开发指南.md:272`：`#### JavaScript/TypeScript` 改为 `#### JavaScript`；并在第 277 行 `- 必须添加中文注释` 之后追加一行 `- 本项目为纯 JavaScript，不引入 TypeScript（仓库无 \`.ts\` 文件，\`typescript\` 依赖已移除）`。

- [ ] **Step 4: 重写部署配置示例**

`docs/新手开发指南.md:738-757`（"### 2. 部署配置"下的代码块）整体替换为：

```javascript
// vite.config.js（Vite 8）
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    // minify 默认为 'oxc'，无需配置；要用 terser 须自行安装 terser 依赖
  },
})
```

并在代码块之后新增：

```markdown
> Vite 8 要点：
> - 打包器为 Rolldown：原 `build.rollupOptions` 改名 `build.rolldownOptions`，对象形式的 `manualChunks` 已移除。
> - 默认 `build.target` 为 `baseline-widely-available`（Chrome / Edge 111、Firefox 114、Safari 16.4），与根目录 `.browserslistrc` 一致；不再产出 legacy 包。
```

- [ ] **Step 5: 回写 ROADMAP 状态**

`docs/ROADMAP.md:177` 的阶段 2 行，状态列由 `待办` 改为 `✅ 已执行（执行当日日期）`。

- [ ] **Step 6: 验证文档无残留旧引用**

Run: `grep -nE "minify: 'terser'|rollupOptions: \{|plugin-legacy|partytown|>= 18\.0\.0|localhost:5173|JavaScript/TypeScript" docs/新手开发指南.md; git diff --check`
Expected: grep 无输出（`rollupOptions: \{` 只匹配旧示例的写法，不会命中 Step 4 新增说明里的"原 `build.rollupOptions` 改名"一句）；`git diff --check` 无输出。

- [ ] **Step 7 (仅获授权后): Commit**

```bash
git add docs/新手开发指南.md docs/ROADMAP.md
git commit -m "docs: 同步阶段 2 构建层升级说明"
```
