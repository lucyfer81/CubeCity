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
