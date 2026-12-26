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
