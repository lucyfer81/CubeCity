import { expect, test } from '@playwright/test'

const creditsSelector = 'header .resource-display .text-sm'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
})

test('语言可双向切换，刷新后的首屏直接使用保存的语言', async ({ page }) => {
  // 记录第一次渲染的标签，避免最终状态正确却漏掉首屏语言闪回。
  await page.addInitScript((selector) => {
    const observer = new MutationObserver(() => {
      const label = document.querySelector(selector)?.textContent.trim()
      if (label) {
        window.firstCreditsLabel = label
        observer.disconnect()
      }
    })
    observer.observe(document, { subtree: true, childList: true, characterData: true })
  }, creditsSelector)

  await page.goto('/')
  const credits = page.locator(creditsSelector).first()
  await expect(credits).toHaveText('Credits')
  await page.getByRole('button', { name: '中', exact: true }).click()
  await expect(credits).toHaveText('金币')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await expect(credits).toHaveText('Credits')
  await page.getByRole('button', { name: '中', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('gameState'))?.language)).toBe('zh')

  await page.reload()
  await expect(credits).toHaveText('金币')
  expect(await page.evaluate(() => window.firstCreditsLabel)).toBe('金币')
})

test('面板、按钮交互态及滚动条保留原有计算样式', async ({ page }) => {
  await page.goto('/')
  const sidebar = page.locator('aside.industrial-panel.custom-scrollbar')
  await expect(sidebar).toHaveCSS('background-image', 'linear-gradient(145deg, rgb(45, 45, 45), rgb(26, 26, 26))')
  await expect(sidebar).toHaveCSS('border-top-color', 'rgb(64, 64, 64)')
  await expect(sidebar).toHaveCSS('scrollbar-width', 'thin')
  await expect(sidebar).toHaveCSS('scrollbar-color', 'rgb(59, 59, 59) rgb(24, 24, 27)')
  expect(await sidebar.evaluate(el => getComputedStyle(el, '::-webkit-scrollbar').width)).toBe('8px')

  const button = sidebar.locator('button.industrial-button').first()
  await expect(button).toHaveCSS('background-image', 'linear-gradient(145deg, rgb(64, 64, 64), rgb(45, 45, 45))')
  await button.hover()
  await expect(button).toHaveCSS('background-image', 'linear-gradient(145deg, rgb(74, 74, 74), rgb(51, 51, 51))')
  await expect(button).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -1)')
  await expect(button).toHaveCSS('box-shadow', 'rgba(0, 0, 0, 0.4) 0px 4px 8px 0px')
  await page.mouse.down()
  await expect(button).toHaveCSS('box-shadow', 'rgba(0, 0, 0, 0.3) 0px 2px 4px 0px inset')
  await page.mouse.up()
})
