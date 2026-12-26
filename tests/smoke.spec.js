import { expect, test } from '@playwright/test'

/**
 * 阶段 0 回归安全网（docs/ROADMAP.md）
 *
 * 设计要点：
 * 1. 建造走 page.evaluate 调 Pinia action（setTile），不模拟点击 3D canvas
 *    ——依赖相机位置与 raycast，极脆弱
 * 2. 断言 console 无 warn/error——three 的弃用全是 console.warn，
 *    升级后一跑即知哪里要改，比翻 changelog 可靠
 * 3. canvas 截图基线（toHaveScreenshot）——three r182+ 阴影重做后视觉一定变，
 *    纯功能 smoke 照样绿，需要人工看一眼差异是否可接受
 */

const PLACE_TILE = { x: 1, y: 1, building: 'house' }

/**
 * 已知存量/环境噪音白名单（逐条精确匹配，不得放宽成任意 warn 都放行）：
 * - software WebGL 弃用、GL Driver Message：headless 软件渲染的 Chromium 提示，与本仓库代码无关
 * - [intlify] Detected HTML：引导文案里有意包含 <kbd> 标签，vue-i18n 的安全提醒，存量行为
 * 目的是拦截升级引入的新警告（如 three 弃用 console.warn），而非消灭所有输出。
 */
const KNOWN_ISSUE_PATTERNS = [
  /Automatic fallback to software WebGL has been deprecated/,
  /GL Driver Message \(OpenGL, Performance/,
  /\[intlify\] Detected HTML in /,
]

function unknownIssues(issues) {
  return issues.filter(issue => !KNOWN_ISSUE_PATTERNS.some(pattern => pattern.test(issue)))
}

/** 在页面上下文中获取 gameState store 实例（Vue 3 根实例挂在 #app.__vue_app__ 上） */
function getTile(page) {
  return page.evaluate(({ x, y }) => {
    const app = document.querySelector('#app').__vue_app__
    const store = app.config.globalProperties.$pinia._s.get('gameState')
    return store.getTile(x, y)
  }, PLACE_TILE)
}

/** 通过 Pinia action 建造（合并 patch 语义与 interactor/handlers.js 的 handleBuildMode 一致） */
function placeBuilding(page) {
  return page.evaluate(({ x, y, building }) => {
    const app = document.querySelector('#app').__vue_app__
    const store = app.config.globalProperties.$pinia._s.get('gameState')
    store.setTile(x, y, {
      type: 'ground',
      building,
      direction: 0,
      level: 1,
      outputFactor: 1,
    })
  }, PLACE_TILE)
}

test('打开页面 → 建造建筑 → 刷新后存档恢复', async ({ page }) => {
  const issues = []
  const onConsole = (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      issues.push(`[console.${msg.type()}] ${msg.text()}`)
  }
  const onPageError = err => issues.push(`[pageerror] ${err.message}`)
  page.on('console', onConsole)
  page.on('pageerror', onPageError)

  // 标记非首访，跳过新手引导弹窗，保证运行路径确定
  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))

  await page.goto('/')

  // WebGL 场景与 Vue UI 就绪
  const canvas = page.locator('canvas').first()
  await expect(canvas).toBeVisible()
  await expect(page.getByText('HeXian City')).toBeVisible()
  // 等模型/纹理等资源加载完（dev server 走网络），再留首帧渲染余量
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(2000)

  // ---- 建造：走 Pinia action，绕开 3D raycast ----
  await placeBuilding(page)
  const placed = await getTile(page)
  expect(placed.building).toBe(PLACE_TILE.building)
  expect(placed.type).toBe('ground')

  // ---- 持久化：pinia-plugin-persistedstate 同步写入 localStorage ----
  await expect
    .poll(() => page.evaluate(({ x, y }) =>
      JSON.parse(localStorage.getItem('gameState') ?? 'null')
        ?.metadata?.[x]?.[y]
        ?.building ?? null, PLACE_TILE))
    .toBe(PLACE_TILE.building)

  // ---- 刷新：存档恢复 ----
  await page.reload()

  const restored = await getTile(page)
  expect(restored.building).toBe(PLACE_TILE.building)

  // 有存档时会出现恢复提示，点「继续」走正常恢复路径
  const continueButton = page.getByRole('button', { name: /Continue Last Game/i })
  await expect(continueButton).toBeVisible()
  await continueButton.click()
  await expect(continueButton).toBeHidden()

  // 场景按恢复后的 metadata 重建（city.js 构造时读 store），等渲染稳定
  await page.waitForTimeout(2000)

  // ---- canvas 截图基线：升级渲染层后人工核对视觉差异 ----
  await expect(canvas).toHaveScreenshot('city-canvas.png')

  // ---- console 无新增 warn/error（three 弃用警告一跑即知；白名单见 KNOWN_ISSUE_PATTERNS）----
  expect(unknownIssues(issues)).toEqual([])
})
