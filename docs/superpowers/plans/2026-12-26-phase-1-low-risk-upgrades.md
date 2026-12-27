# 阶段 1：低风险升级与顺手修复实施计划

> **For agentic workers:** This document is a plan, not authorization to execute or commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在阶段 0 smoke 安全网保护下，完成 #37 图标修复、`cannon` → `cannon-es`、`three` 0.172 → 0.188 及配套文档同步，每项独立可回滚。

**Architecture:** 三个小步依赖升级 + 一个文档同步任务；每个代码任务先写/利用失败检查再改代码，改完跑阶段 0 smoke（console warn/error 断言 + canvas 截图）与 lint。无新业务模块，不改变现有公共类签名。

**Tech Stack:** Vue 3、Pinia、Three.js 0.188、cannon-es 0.20、Vite 5（阶段 1 不动）、Playwright smoke、pnpm。

**Spec:** `docs/ROADMAP.md`（§2.1 依赖现状、§3.1 #37、§5 阶段 1、§8 文档同步）

## 文件结构

- `src/components/BuildingSidebar.vue`：只改第 97 行价格图标。
- `src/js/world/physics-world.js`、`src/js/components/text-mesh.js`：`cannon-es` ESM 命名空间导入；后者同时统一 addons 路径。
- `package.json`、`pnpm-lock.yaml`：`cannon` → `cannon-es@^0.20.0`、`three@^0.188.0`。
- `src/js/renderer.js`：阴影类型 `PCFSoftShadowMap` → `PCFShadowMap`。
- `src/js/components/tiles/buildings/road.js`：移除 `three/src` 深度导入，改用 `THREE.MathUtils.DEG2RAD`。
- `src/js/camera.js`、`src/js/utils/stats.js`、`src/js/utils/resources.js`：`three/examples/jsm` → `three/addons`。
- `tests/phase1.spec.js`（新建）：阶段 1 回归测试（侧栏图标、`cannon-es` 契约、道路旋转、导入路径约束）。
- `tests/smoke.spec.js-snapshots/city-canvas-chromium-linux.png`：three 升级后经人工确认再更新。
- `docs/新手开发指南.md`、`docs/TD.md`、`docs/ROADMAP.md`：阶段 1 文档同步。

## Global Constraints

- 范围只做阶段 1：不升级 Vite / Tailwind / Playwright / ESLint，不做 `resources.js` 死 loader 清理、legacy/browserslist、partytown、移动端等阶段 2+ 工作。
- 分支/工作区：不使用 git worktree；从 `main@e76829d` 新建分支 `chore/phase-1-upgrades` 执行；未获授权不提交。
- 每项独立 commit，遵循 commitlint 的 conventional commits；依赖变更只维护 `pnpm-lock.yaml`，不得产生 `yarn.lock` / `package-lock.json`。
- 版本精确值：`cannon-es@^0.20.0`（移除 `cannon`），`three@^0.188.0`。
- `cannon-es` 是 ESM-only 且无 default export：两处导入必须写成 `import * as CANNON from 'cannon-es'`。
- three addons 统一用 `three/addons/...`；禁止 `three/examples/jsm/...` 与 `three/src/...`；阴影类型用 `THREE.PCFShadowMap`。
- 每个代码任务跑 `pnpm test`（阶段 0 smoke 含 console warn/error 断言与 canvas 截图）与 `pnpm lint`；不得放宽 `tests/smoke.spec.js` 的 `KNOWN_ISSUE_PATTERNS` 白名单。
- 截图基线：只有人工确认差异仅为 r182 阴影重做（无黑面/缺面/整体渲染破损）后，才允许用 `--update-snapshots` 更新 `tests/smoke.spec.js-snapshots/city-canvas-chromium-linux.png`。
- 阶段 1 文档同步：核对 `docs/新手开发指南.md`、`docs/TD.md` 的引擎与阴影 API 描述，并回写 `docs/ROADMAP.md` §8 阶段 1 状态。

## Review Focus

- 任意建筑卡片的价格图标都应是 `💰` 而非电力 `⚡`（#37 一处修改覆盖所有卡片）→ Task 1 侧栏测试。
- `physics-world.js` 运行时被页面加载，但 `text-mesh.js` 是未被引用的死代码：两者都必须使用可解析的 `cannon-es` 命名空间导入，且 `ConeTwistConstraint` / `ContactMaterial` 参数仍受支持 → Task 2 两个 `cannon-es` 测试。
- 死代码与未走过的导入路径不会被 smoke 执行：`src` 下不得残留 `cannon`、`three/examples/jsm`、`three/src` 导入 → Task 2/Task 3 源码约束测试。
- 相邻道路刷新时 `refreshView` 仍应把道路旋转 90°（`DEG2RAD` 来源变更后不得抛 ReferenceError）→ Task 3 道路测试。
- three r186+ 移除 `PCFSoftShadowMap` 会触发 console warn，r182 阴影重做会改变画面：smoke 无新增 warn 且截图 diff 人工确认后才更新 → Task 3 的 smoke 失败/通过检查步骤。

---

### Task 1: #37 建造侧栏价格图标

**Files:**
- Modify: `src/components/BuildingSidebar.vue:97`
- Test: `tests/phase1.spec.js`（新建，先落侧栏测试）

**Interfaces:**
- Consumes: 阶段 0 Playwright 配置（`baseURL http://localhost:3000`，`webServer` 自动起 `pnpm dev`）；Pinia 可通过 `#app.__vue_app__.config.globalProperties.$pinia` 访问。
- Produces: `tests/phase1.spec.js` 中的侧栏回归测试；卡片价格行 `<span class="text-xs">💰</span>`。

- [ ] **Step 1: 写失败测试**

```js
// tests/phase1.spec.js
import { expect, test } from '@playwright/test'

test('建造侧栏每张建筑卡片的价格图标为 💰', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
  await page.goto('/')

  const costs = page.locator('.building-card-industrial .text-industrial-yellow')
  await expect(costs.first()).toBeVisible()
  const texts = await costs.allTextContents()
  expect(texts.length).toBeGreaterThan(0)
  for (const text of texts) {
    expect(text).toContain('💰')
    expect(text).not.toContain('⚡')
  }
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test -- tests/phase1.spec.js -g "价格图标"`
Expected: FAIL（卡片价格文本包含 `⚡`，不含 `💰`）

- [ ] **Step 3: 修改图标**

`src/components/BuildingSidebar.vue:97` 将 `<span class="text-xs">⚡</span>` 改为 `<span class="text-xs">💰</span>`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm test -- tests/phase1.spec.js -g "价格图标"`
Expected: PASS（1 passed）

- [ ] **Step 5: 跑阶段 0 smoke 与 lint**

Run: `pnpm test`，然后 `pnpm lint`
Expected: 两者均 exit 0；smoke 的截图与 console 断言通过。

- [ ] **Step 6 (仅获授权后): Commit**

```bash
git add src/components/BuildingSidebar.vue tests/phase1.spec.js
git commit -m "fix(sidebar): 修正建造侧栏价格图标为 💰 (#37)"
```

---

### Task 2: `cannon` → `cannon-es`

**Files:**
- Modify: `package.json`、`pnpm-lock.yaml`
- Modify: `src/js/world/physics-world.js:1`
- Modify: `src/js/components/text-mesh.js:1`
- Test: `tests/phase1.spec.js`（追加 `cannon-es` 契约与导入约束测试）

**Interfaces:**
- Consumes: Task 1 的测试文件；`text-mesh.js` 使用的 `CANNON` API：`Material`、`ContactMaterial`（含 `frictionEquationStiffness` 等选项）、`Body`、`Box`、`Vec3`、`ConeTwistConstraint`、`applyLocalImpulse`；`physics-world.js` 使用的 `World`、`world.gravity.set`、`world.step(1/60, deltaTime, 3)`。
- Produces: `package.json` 中 `"cannon-es": "^0.20.0"`（无 `"cannon"`）；两个模块继续默认导出原类（无签名变化）；`tests/phase1.spec.js` 新增两个 `cannon` 测试。

- [ ] **Step 1: 写失败测试**

在 `tests/phase1.spec.js` 顶部（`@playwright/test` 导入之前，空一行）加入 `import { readFileSync } from 'node:fs'`，并在文件末尾追加：

```js
test('cannon-es 提供 text-mesh.js 用到的约束与接触材质 API', async () => {
  const CANNON = await import('cannon-es')
  const contactMaterial = new CANNON.ContactMaterial(
    new CANNON.Material(),
    new CANNON.Material(),
    {
      friction: 0.002,
      frictionEquationStiffness: 1e6,
      frictionEquationRelaxation: 3,
      restitution: 0.2,
      contactEquationStiffness: 1e20,
      contactEquationRelaxation: 3,
    },
  )
  const world = new CANNON.World()
  world.addContactMaterial(contactMaterial)
  const a = new CANNON.Body({ mass: 1 })
  const b = new CANNON.Body({ mass: 1 })
  const constraint = new CANNON.ConeTwistConstraint(a, b, {
    pivotA: new CANNON.Vec3(1, 0, 0),
    pivotB: new CANNON.Vec3(0, 0, 0),
  })
  world.addBody(a)
  world.addBody(b)
  world.addConstraint(constraint)
  expect(typeof a.applyLocalImpulse).toBe('function')
  world.step(1 / 60, 1 / 60, 3)
})

test('cannon 迁移只使用 cannon-es 命名空间导入', () => {
  for (const file of ['src/js/world/physics-world.js', 'src/js/components/text-mesh.js']) {
    const source = readFileSync(file, 'utf8')
    expect(source, file).not.toMatch(/from ['"]cannon['"]/)
    expect(source, file).toContain("import * as CANNON from 'cannon-es'")
  }
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test -- tests/phase1.spec.js -g "cannon"`
Expected: FAIL（`cannon-es` 包不存在；两文件仍导入 `'cannon'`）

- [ ] **Step 3: 替换依赖**

Run: `pnpm remove cannon`，再 `pnpm add cannon-es@^0.20.0`
Expected: `package.json` 出现 `"cannon-es": "^0.20.0"` 且不再有 `"cannon"`；`pnpm-lock.yaml` 同步变化。

- [ ] **Step 4: 确认 smoke 失败**

Run: `pnpm test -- tests/smoke.spec.js`
Expected: FAIL（页面加载报找不到 `cannon` 模块 / Vite 错误覆盖层）

- [ ] **Step 5: 改两处导入**

`src/js/world/physics-world.js:1` 与 `src/js/components/text-mesh.js:1` 的 `import CANNON from 'cannon'` 均改为 `import * as CANNON from 'cannon-es'`。

- [ ] **Step 6: 运行测试确认通过**

Run: `pnpm test -- tests/phase1.spec.js`，然后 `pnpm test`、`pnpm lint`
Expected: `tests/phase1.spec.js` 全绿（3 passed）；完整 smoke 通过且截图不变；lint exit 0。

- [ ] **Step 7 (仅获授权后): Commit**

```bash
git add package.json pnpm-lock.yaml src/js/world/physics-world.js src/js/components/text-mesh.js tests/phase1.spec.js
git commit -m "chore(deps): 用 cannon-es 0.20 替换已废弃的 cannon 0.6"
```

---

### Task 3: `three` 0.172 → 0.188

**Files:**
- Modify: `package.json`、`pnpm-lock.yaml`
- Modify: `src/js/renderer.js:26`
- Modify: `src/js/components/tiles/buildings/road.js:1` 及文件内 9 处 `DEG2RAD`
- Modify: `src/js/camera.js:3-4`、`src/js/utils/stats.js:1`、`src/js/utils/resources.js:2-10`、`src/js/components/text-mesh.js:3`
- Test: `tests/phase1.spec.js`（追加道路旋转测试、导入路径约束测试）
- Update: `tests/smoke.spec.js-snapshots/city-canvas-chromium-linux.png`

**Interfaces:**
- Consumes: Task 1/2 的 `tests/phase1.spec.js`；Pinia store 的 `setTile(x, y, patch)`；`window.Experience.world.city.getTile(x, y).buildingInstance.mesh.rotation.y`；`Road.refreshView(city)` 的既有旋转行为。
- Produces: `three@^0.188.0`；`renderer.js` 使用 `THREE.PCFShadowMap`；`road.js` 使用 `import * as THREE from 'three'` + `THREE.MathUtils.DEG2RAD`；全部 addons 导入为 `three/addons/...`；新增两个回归测试；更新后的截图基线。

**说明:** ROADMAP 已核对 r173~r188，唯一 API 破坏点是 `renderer.js:26`；`environment.js` 无预期代码改动，阴影视觉变化由截图基线覆盖。

- [ ] **Step 1: 写约束测试与道路测试**

将 `tests/phase1.spec.js` 顶部导入更新为：

```js
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'
```

在文件末尾追加：

```js
test('src 内 three 导入不使用 examples/jsm 或 src 深层路径', () => {
  const files = readdirSync('src', { recursive: true })
    .filter(file => /\.(js|vue)$/.test(String(file)))
  expect(files.length).toBeGreaterThan(0)
  for (const file of files) {
    const source = readFileSync(join('src', String(file)), 'utf8')
    expect(source, String(file)).not.toMatch(/from ['"]three\/(?:examples\/jsm|src)\//)
  }
})

test('相邻道路刷新后的旋转为 90 度且无页面错误', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', err => pageErrors.push(err.message))
  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
  await page.goto('/')
  await page.waitForLoadState('networkidle')

  await page.evaluate(() => {
    const store = document.querySelector('#app').__vue_app__
      .config.globalProperties.$pinia._s.get('gameState')
    const road = { type: 'ground', building: 'road', direction: 0, level: 1 }
    store.setTile(1, 1, road)
    store.setTile(2, 1, road)
  })
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('gameState') ?? 'null')?.metadata?.[2]?.[1]?.building ?? null,
  )).toBe('road')

  await page.reload()
  await page.getByRole('button', { name: /Continue Last Game/i }).click()
  await expect.poll(() => page.evaluate(() => {
    const road = window.Experience?.world?.city?.getTile(1, 1)?.buildingInstance
    return road?.mesh ? Math.abs(road.mesh.rotation.y - Math.PI / 2) < 1e-6 : null
  }), { timeout: 15000 }).toBe(true)
  expect(pageErrors).toEqual([])
})
```

- [ ] **Step 2: 运行约束测试确认失败**

Run: `pnpm test -- tests/phase1.spec.js -g "three 导入"`
Expected: FAIL（命中 `src/js/camera.js` / `resources.js` / `stats.js` / `text-mesh.js` / `road.js` 的旧路径）

- [ ] **Step 3: 升级依赖并确认 smoke 失败**

Run: `pnpm add three@^0.188.0`，然后 `pnpm test -- tests/smoke.spec.js`
Expected: `package.json` 中 `"three": "^0.188.0"`；smoke FAIL（截图因 r182 阴影重做不匹配，且/或 console 断言捕获 `PCFSoftShadowMap` 相关告警）。

- [ ] **Step 4: 修改阴影类型**

`src/js/renderer.js:26`：`THREE.PCFSoftShadowMap` 改为 `THREE.PCFShadowMap`。

- [ ] **Step 5: 修改道路角度导入**

`src/js/components/tiles/buildings/road.js`：删除第 1 行 `import { DEG2RAD } from 'three/src/math/MathUtils.js'`，改为 `import * as THREE from 'three'`；把文件内 9 处 `DEG2RAD` 全部替换为 `THREE.MathUtils.DEG2RAD`。

- [ ] **Step 6: 统一 addons 路径**

- `src/js/camera.js:3-4`：两条 `three/examples/jsm/controls/...` 改为 `three/addons/controls/...`。
- `src/js/utils/stats.js:1`：改为 `import Stats from 'three/addons/libs/stats.module.js'`。
- `src/js/utils/resources.js:2-10`：9 条 loader 导入的前缀 `three/examples/jsm/` 全部改为 `three/addons/`。
- `src/js/components/text-mesh.js:3`：改为 `three/addons/geometries/TextGeometry.js`。

- [ ] **Step 7: 运行新增测试确认通过**

Run: `pnpm test -- tests/phase1.spec.js`
Expected: PASS（5 passed，含道路旋转与 three 导入约束）

- [ ] **Step 8: 跑 smoke 并人工核对截图差异**

Run: `pnpm test -- tests/smoke.spec.js`
Expected: 若截图超出 1% 容差则仅在截图断言 FAIL，无运行时/pageerror 错误；打开 `test-results/` 中 actual/diff 图，确认只有阴影软硬/边缘变化，模型、地形、UI 完整，无黑面/缺面/整体异常后进入下一步（若未失败则记录差异在容差内，无需改基线）。

- [ ] **Step 9: 更新截图基线并全量验证**

Run: `pnpm test -- tests/smoke.spec.js --update-snapshots`
Expected: 重写 `tests/smoke.spec.js-snapshots/city-canvas-chromium-linux.png`。

Run: `pnpm test`，然后 `pnpm build`、`pnpm lint`
Expected: 全部 exit 0；smoke 的 console warn/error 断言通过；生产构建可解析所有 `three/addons` 路径。

- [ ] **Step 10 (仅获授权后): Commit**

```bash
git add package.json pnpm-lock.yaml src/js/renderer.js src/js/components/tiles/buildings/road.js src/js/camera.js src/js/utils/stats.js src/js/utils/resources.js src/js/components/text-mesh.js tests/phase1.spec.js tests/smoke.spec.js-snapshots/city-canvas-chromium-linux.png
git commit -m "chore(deps): 升级 three 到 0.188 并迁移阴影与 addons 路径"
```

---

### Task 4: 阶段 1 文档同步

**Files:**
- Modify: `docs/新手开发指南.md:61`
- Modify: `docs/ROADMAP.md:176`
- Verify (no edit expected): `docs/TD.md`

**Interfaces:**
- Consumes: Task 2 的 `cannon-es` 结果与 Task 3 的 `three` 结果。
- Produces: 文档中物理引擎名称更新为 `cannon-es`；ROADMAP §8 阶段 1 状态回写完成；确认 TD.md 无引擎版本/阴影 API 失实描述。

- [ ] **Step 1: 更新新手开发指南物理引擎条目**

`docs/新手开发指南.md:61`：`| **Cannon.js** | 物理引擎 |` 改为 `| **cannon-es** | 物理引擎 |`。

- [ ] **Step 2: 核对 TD.md**

Run: `grep -niE "cannon|pcf|shadow|three/(src|examples)" docs/TD.md`
Expected: 无输出；`docs/TD.md:609` 的 `THREE.MathUtils.degToRad` 在 r188 仍有效，无需修改。

- [ ] **Step 3: 回写 ROADMAP 状态**

`docs/ROADMAP.md:176` 的阶段 1 行状态由 `待办` 改为 `✅ 已执行（2026-12-26）`。

- [ ] **Step 4: 验证文档无残留旧引用**

Run: `grep -rnE "Cannon\.js|PCFSoftShadowMap|three/examples/jsm|three/src/" docs/新手开发指南.md docs/TD.md; git diff --check`
Expected: grep 无输出，`git diff --check` exit 0。

- [ ] **Step 5 (仅获授权后): Commit**

```bash
git add docs/新手开发指南.md docs/ROADMAP.md
git commit -m "docs: 同步阶段 1 的 cannon-es 与 three 升级说明"
```
