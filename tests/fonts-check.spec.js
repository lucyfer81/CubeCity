import { expect, test } from '@playwright/test'

// 临时检查：自托管字体生效、第三方字体域名零请求。
test('Orbitron 本地加载，无 Google 字体请求', async ({ page }) => {
  const thirdPartyFontRequests = []
  page.on('request', (req) => {
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(req.url()))
      thirdPartyFontRequests.push(req.url())
  })

  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
  await page.goto('/')
  await page.waitForLoadState('networkidle')

  // 字体已就绪（可变字重 400–900 两端各验一次）
  const loaded400 = await page.evaluate(() => document.fonts.check('16px Orbitron'))
  const loaded900 = await page.evaluate(() => document.fonts.check('900 16px Orbitron'))
  expect(loaded400).toBe(true)
  expect(loaded900).toBe(true)

  expect(thirdPartyFontRequests).toEqual([])
})
