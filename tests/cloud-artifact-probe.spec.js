import { expect, test } from '@playwright/test'

test('云端验收探针：故意失败以验证报告上传', async ({ page }) => {
  await page.goto('/')
  expect('artifact probe').toBe('intentional failure')
})
