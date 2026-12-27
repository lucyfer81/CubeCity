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

  // Tailwind 4 经 @tailwindcss/vite 生成、再由 Lightning CSS 按 browserslist 压缩降级后，工具类仍是正确的计算样式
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
