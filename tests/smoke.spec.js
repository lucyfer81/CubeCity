import { expect, test } from '@playwright/test'

import { getTile, PLACE_TILE, placeBuilding, unknownIssues } from './helpers.js'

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

  // ---- 桌面布局不回退（阶段 2.5）----
  const asides = page.locator('aside')
  await expect(asides).toHaveCount(4)
  for (let i = 0; i < 4; i++)
    await expect(asides.nth(i)).toBeVisible()
  await expect(page.locator('div.fixed.bottom-24 > button')).toBeHidden()
  await expect(page.locator('div.fixed.top-20 > button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Map|地图/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Guide|指南/ })).toBeVisible()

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
