# 阶段 2.5：合入移动端布局骨架实施计划

> **For agentic workers:** This document is a plan, not authorization to execute or commit.

**Goal:** 把 wendao2004 `mobile-style` 中真正做了 `md:` 双布局的三个组件合入本仓库，桌面端零回退、截图基线不变，移动端（<768px）具备"侧栏隐藏 → 浮动按钮 → 抽屉"骨架。

**Spec:** `docs/ROADMAP.md` §3.2、§5 阶段 2.5。**本计划修正了 spec 前提：mobile-style 不能整段 cherry-pick。**

## 对 spec 的修正（执行者必读）

ROADMAP 说"可 cherry-pick 而非参考"。逐文件核查（基线 `0191f51`，分支头 `2ab2ad85925471caf6c54b5f18d11b3fc19bde8b`）后：

| 文件 | mobile 侧实际内容 | 处置 |
| --- | --- | --- |
| `AppLayout.vue` | 左右 `<aside>` 加 `hidden md:block` | 整文件取 |
| `BuildingSidebar.vue` | 桌面侧栏保留；新增 Teleport 浮动按钮 `fixed bottom-24 left-4 … md:hidden` + 底部抽屉 + 遮罩 | 整文件取，改 2 处 |
| `BuildingDetails.vue` | 桌面侧栏保留；新增浮动按钮 `fixed top-20 right-4 … md:hidden` + 右侧抽屉 `w-[300px]` + 遮罩；选中建筑即自动开抽屉 | 整文件取 |
| `interactor/utils.js` | `getIntersectedTile` 加 `if (!cityGroup) return null` | 整文件取 |
| `app.webmanifest` | 模板文案改游戏文案；图标 png → webp（png 本就不存在） | 整文件取 |
| `index.html` | viewport 禁缩放；meta 改文案；**删 Google Fonts** | 手工：只改 viewport + 3 行 meta，**保留 Google Fonts** |
| `global.css` | 2 条触屏声明；**10 个与 `index.scss` 重复且值不同的 class**；`scroll-behavior: smooth` | 手工：只加 2 条触屏声明 |
| `TopBar.vue` | **替换式重写，0 个 `md:`**：丢 i18n、音量滑块、**地图总览入口**（`setShowMapOverview(true)` 全仓库无调用者） | 不进 |
| `DashboardFooter.vue` / `GuideModal.vue` | 替换式重写，0 个 `md:` | 不进 |
| `App.vue` / `useGameState.js` | GuideModal 提升到 store，依赖 TopBar 不渲染它 | 不进 |
| `AudioManager.vue` / `resources.js` | uniapp 桥接 | 不进 |
| `2ab2ad8` 其余 8 个 js | 画质降级：`shadowMap.enabled = false`、`antialias: false`、`MeshBasicMaterial`、pixelRatio 封顶——与阶段 1 阴影升级矛盾，必改截图 | 不进 |
| `package-lock.json` / `yarn.lock` | — | 不进 |

TopBar / Footer / Guide 的移动端布局留阶段 4，参考 `git show 2ab2ad8:src/components/<文件>`。

## 约束

- 从 `main` 新建分支 `chore/phase-2-5-mobile-layout`，不用 worktree，未授权不提交。
- 取文件一律 `git checkout 2ab2ad8 -- <path>`，**不用 cherry-pick**。fetch 后不要再 fetch（覆盖 FETCH_HEAD）。fetch 超时加 `-c http.proxy=http://127.0.0.1:1081`。
- 不碰 TopBar / DashboardFooter / GuideModal / App.vue / useGameState / AudioManager / resources / renderer / camera。
- 截图基线不更新；`KNOWN_ISSUE_PATTERNS` 不扩充。
- 移动端定位器：建造浮动按钮用 `div.fixed.bottom-24 > button`（`getByRole('button', { name: '🏗️' })` 在桌面会命中 DashboardFooter 的 "🏗️ Build"）；详情浮动按钮 `div.fixed.top-20 > button`。

---

### Task 1: 合入代码与测试

**Files:** 替换 `AppLayout.vue` / `BuildingSidebar.vue` / `BuildingDetails.vue` / `app.webmanifest` / `interactor/utils.js`；修改 `BuildingSidebar.vue`（2 处）、`index.html`（4 行）、`global.css`（+7 行）、`playwright.config.js:12`、`tests/smoke.spec.js`（+10 行）；新建 `tests/mobile-layout.spec.js`。

- [ ] **Step 1: 建分支，取文件，修正**

```bash
git checkout -b chore/phase-2-5-mobile-layout main
git fetch --no-tags https://github.com/wendao2004/CubeCity mobile-style
git rev-parse FETCH_HEAD   # 期望 2ab2ad85925471caf6c54b5f18d11b3fc19bde8b
git checkout 2ab2ad8 -- src/components/layout/AppLayout.vue src/components/BuildingSidebar.vue src/components/BuildingDetails.vue public/app.webmanifest src/js/tools/interactor/utils.js
# mobile 复制了 #37 的 ⚡ 标价 bug 到新增卡片，两处改 💰
sed -i 's|<span class="text-xs">⚡</span>|<span class="text-xs">💰</span>|; s|⚡{{ b.levels\[1\].cost }}|💰{{ b.levels[1].cost }}|' src/components/BuildingSidebar.vue
grep -c '⚡' src/components/BuildingSidebar.vue   # 期望 0
npx eslint --fix src/components/layout/AppLayout.vue src/components/BuildingSidebar.vue src/components/BuildingDetails.vue
git status --short   # 期望恰好 5 个 M
```

- [ ] **Step 2: 手工改动**

`index.html`：第 7 行 viewport 改为 `content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"`；`application-name` / `description` / `keywords` 五行改为：

```html
  <meta name="application-name" content="工业城市模拟器" />
  <meta name="description" content="一款基于 Three.js 的工业城市建设模拟游戏" />
  <meta name="keywords" content="工业城市,城市建设,模拟游戏,Three.js,Vue3" />
```

Google Fonts 三行不动。

`src/css/global.css` 第 17–21 行 `html, body { … }` 块改为：

```css
html,
body {
  width: 100%;
  height: 100%;
  /* iOS < 13 惯性滚动；新系统已默认，保留以覆盖旧 webview */
  -webkit-overflow-scrolling: touch;
}

/* 触屏点击高亮会盖住 3D canvas 上的建筑预览，统一去除 */
* {
  -webkit-tap-highlight-color: transparent;
}
```

`playwright.config.js:12`：`timeout: 60 * 1000,` → `timeout: 120 * 1000,`（基线最慢测试已 53s，新增 3D 测试会超时；CI `workers: 1` 不受影响）。

- [ ] **Step 3: 新建 `tests/mobile-layout.spec.js`**

```js
import { existsSync, readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

/**
 * 阶段 2.5 移动端布局合入：源码断言钉住"不该进的没进"，再用 390×844 视口证明骨架可用。
 */

function read(path) {
  return readFileSync(path, 'utf8')
}

test('未合入 uniapp 桥接、画质降级与多余 lockfile', () => {
  for (const file of ['src/components/AudioManager.vue', 'src/js/utils/resources.js'])
    expect(read(file), file).not.toMatch(/\buni\b|uniapp|isUniApp/i)

  const renderer = read('src/js/renderer.js')
  expect(renderer).toContain('antialias: true')
  expect(renderer).toContain('shadowMap.enabled = true')
  expect(renderer).not.toMatch(/Math\.min\(window\.devicePixelRatio/)
  expect(read('src/js/camera.js')).toMatch(/0\.1,\s*100,/)
  for (const file of ['src/js/components/tiles/tile.js', 'src/js/components/tiles/building.js'])
    expect(read(file), file).toContain('MeshStandardMaterial')
  expect(read('src/js/components/text-mesh.js')).not.toContain('flatShading')
  expect(read('src/js/tools/interactor.js')).not.toContain('raycastInterval')

  expect(existsSync('package-lock.json')).toBe(false)
  expect(existsSync('yarn.lock')).toBe(false)
})

test('布局文件保留桌面分支，#37 覆盖移动端卡片，触屏声明最小化', () => {
  const sidebar = read('src/components/BuildingSidebar.vue')
  expect(sidebar).toContain('hidden md:block')
  expect(sidebar).toContain('md:hidden')
  expect(sidebar).not.toMatch(/>⚡<|⚡\{\{/)
  const details = read('src/components/BuildingDetails.vue')
  expect(details).toContain('hidden md:block')
  expect(details).toContain('md:hidden')
  expect(read('src/components/layout/AppLayout.vue')).toMatch(/<aside class="hidden md:block/g)

  const html = read('index.html')
  expect(html).toMatch(/name="viewport" content="[^"]*user-scalable=no/)
  expect(html).toContain('fonts.googleapis.com')
  const css = read('src/css/global.css')
  expect(css).toContain('-webkit-tap-highlight-color: transparent')
  expect(css).not.toMatch(/^\.industrial-panel \{/m)
  expect(css).not.toContain('scroll-behavior: smooth')
})

test.describe('移动端视口（390×844）', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test.setTimeout(90_000)

  test('侧栏隐藏 → 浮动按钮 → 抽屉选建筑 → 详情抽屉 → 逐层关闭', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
    await page.goto('/')
    await expect(page.locator('canvas').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500)

    // TopBar / Footer 仍是桌面版，若出现横向滚动条 canvas 会被推出视口
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

    const asides = page.locator('aside')
    await expect(asides).toHaveCount(4)
    for (let i = 0; i < 4; i++)
      await expect(asides.nth(i)).toBeHidden()

    const buildFab = page.locator('div.fixed.bottom-24 > button')
    const detailFab = page.locator('div.fixed.top-20 > button')
    const buildDrawerTitle = page.getByRole('heading', { name: '🏗️ 建造单位' })
    const detailDrawerTitle = page.getByRole('heading', { name: '📋 单位详情' })
    await expect(buildFab).toBeVisible()
    await expect(detailFab).toHaveCount(0)
    await expect(buildDrawerTitle).toBeHidden()

    await buildFab.click()
    await expect(buildDrawerTitle).toBeVisible()

    await page.locator('div.grid.grid-cols-4 > div', { hasText: 'Residential' }).click()
    expect(await page.evaluate(() => {
      const app = document.querySelector('#app').__vue_app__
      return app.config.globalProperties.$pinia._s.get('gameState').selectedBuilding?.type
    })).toBe('house')
    await expect(detailFab).toBeVisible()
    await expect(detailDrawerTitle).toBeVisible()

    await page.locator('div.fixed.top-0.right-0').getByRole('button', { name: '✕' }).click()
    await expect(detailDrawerTitle).toBeHidden()
    await expect(buildDrawerTitle).toBeVisible()

    await page.locator('div.fixed.inset-x-0.bottom-0').getByRole('button', { name: '✕' }).click()
    await expect(buildDrawerTitle).toBeHidden()
  })
})
```

- [ ] **Step 4: `tests/smoke.spec.js` 追加桌面断言**

在 `// ---- 建造：走 Pinia action，绕开 3D raycast ----` 之前插入：

```js
  // ---- 桌面布局不回退（阶段 2.5）----
  const asides = page.locator('aside')
  await expect(asides).toHaveCount(4)
  for (let i = 0; i < 4; i++)
    await expect(asides.nth(i)).toBeVisible()
  await expect(page.locator('div.fixed.bottom-24 > button')).toBeHidden()
  await expect(page.locator('div.fixed.top-20 > button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Map|地图/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Guide|指南/ })).toBeVisible()

```

- [ ] **Step 5: 全量回归**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: `16 passed`（smoke 1 + phase1 5 + phase2 6 + preview 1 + mobile-layout 3）；lint `0 errors`（11 warnings 存量）；build 通过；截图不变。已知 flaky：`phase1.spec.js:67` 内部 `expect.poll` 15s 在并行下偶发不够，单跑即过。

- [ ] **Step 6 (仅获授权后): Commit**

```bash
git add index.html public/app.webmanifest src/css/global.css src/js/tools/interactor/utils.js playwright.config.js src/components/layout/AppLayout.vue src/components/BuildingSidebar.vue src/components/BuildingDetails.vue tests/mobile-layout.spec.js tests/smoke.spec.js
git commit -m "feat(layout): 合入移动端响应式布局骨架"
```

---

### Task 2: 文档同步

**Files:** `docs/PRD.md:60`、`:86`；`docs/ROADMAP.md:64`、`:120`、`:122-125`、`:137`、`:152`、`:175`、`:178`

- [ ] **Step 1:** `PRD.md:60`、`:86` 的 `【桌面端已完成，移动端进行中】` 改为 `【桌面端已完成；移动端部分完成——建造/详情侧栏已在 <768px 收进浮动按钮与抽屉，顶栏/底栏/指南弹窗的移动端布局与触屏交互待阶段 4】`。

- [ ] **Step 2:** `ROADMAP.md:64` 中 `**可 cherry-pick 而非参考**，但须排除……时机见阶段 2.5` 整段改为：

```markdown
**逐文件核查后只有 `AppLayout` / `BuildingSidebar` / `BuildingDetails` 做了真正的 `md:` 双布局，可整文件取入**；`TopBar` / `DashboardFooter` / `GuideModal` 是替换式重写（0 个 `md:`，TopBar 丢 i18n、音量滑块、地图入口），`AudioManager.vue` / `resources.js` 是 uniapp 桥接，`2ab2ad8` 全部是画质降级，均不可直接进。见 `docs/superpowers/plans/2026-12-27-phase-2-5-mobile-layout.md`
```

- [ ] **Step 3:** `ROADMAP.md:120` 标题改为 `### 阶段 2.5：合入移动端布局骨架（半天，须在 Tailwind 4 之前）`；`:122-125` 四个列表项改为：

```markdown
- 不用 `cherry-pick`，用 `git checkout 2ab2ad8 -- <path>` 精确取入 `AppLayout.vue`、`BuildingSidebar.vue`、`BuildingDetails.vue` + `app.webmanifest` + `interactor/utils.js`；`index.html` 只取 viewport 禁缩放与 meta 文案（保留 Google Fonts），`global.css` 只取 `-webkit-tap-highlight-color` 与 `-webkit-overflow-scrolling`
- 不进：`TopBar` / `DashboardFooter` / `GuideModal`（替换式重写）、`App.vue` / `useGameState.js`、`AudioManager.vue` / `resources.js`（uniapp）、`2ab2ad8` 全部 js（画质降级）、两个 lockfile
- 桌面零回退由 `tests/mobile-layout.spec.js` 源码约束 + smoke 追加的桌面布局断言 + 截图基线不变钉住；移动端 390×844 有视口测试
- TopBar / 底栏 / 指南弹窗的移动端布局、两步点选交互、canvas 的 `touch-action: none`、字体自托管，留到阶段 4 第 3 项
```

- [ ] **Step 4:** `ROADMAP.md:137` 改为：

```markdown
3. **移动端交互补完**：阶段 2.5 已合入侧栏/详情的双布局与浮动按钮抽屉；这里补 (a) `TopBar` / `DashboardFooter` / `GuideModal` 的移动端布局（参考 `git show 2ab2ad8:src/components/<文件>`，须保留桌面分支、i18n、音量滑块、地图入口），(b) hover 驱动的建筑预览/高亮改为两步点选，(c) `GameCanvas.vue` 的 `<canvas>` 加 `touch-action: none`（iOS 忽略 `user-scalable=no`），(d) `OrbitControls` 触摸手势与 UI 层冲突，(e) 是否自托管 Orbitron
```

- [ ] **Step 5:** `ROADMAP.md:152` 中 `cherry-pick 退化为手工重做` 改为 `取入退化为手工重做（阶段 2.5 实际只取入 3 个 Vue 文件，TopBar / DashboardFooter / GuideModal 留到阶段 4 在 Tailwind 4 上直接写）`。`:178` 阶段 2.5 行 `待办` → `✅ 已执行（日期）`；`:175` 同。`:4` 日期行末尾追加 `；2026-12-27：阶段 2.5 改为精确取文件，见 §3.2`。

- [ ] **Step 6:** Run: `grep -n '移动端进行中' docs/PRD.md; grep -n 'cherry-pick -n' docs/ROADMAP.md; git diff --check` → 前两条无输出。

- [ ] **Step 7 (仅获授权后): Commit**

```bash
git add docs/PRD.md docs/ROADMAP.md
git commit -m "docs: 同步阶段 2.5 移动端布局合入说明"
```
