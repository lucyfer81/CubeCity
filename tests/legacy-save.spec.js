import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

import { getTile, unknownIssues } from './helpers.js'

// 原样取自 a1f8d8f 的 localStorage.gameState（Pinia 3.0.3 / persistedstate 4.4.1）。
// 样本由浏览器调用 setTile、setCityName 和 setCredits 后实际写入，不用当前版本重生成。
const legacySave = readFileSync(new URL('./fixtures/game-state-pinia-3.txt', import.meta.url), 'utf8').trimEnd()

test('旧存档：从 gameState 读取并经「继续」恢复建筑和城市状态', async ({ page }) => {
  const issues = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      issues.push(`[console.${msg.type()}] ${msg.text()}`)
  })
  page.on('pageerror', err => issues.push(`[pageerror] ${err.message}`))

  await page.addInitScript((save) => {
    localStorage.setItem('cubecity_first_visit', 'true')
    localStorage.setItem('gameState', save)
  }, legacySave)
  await page.goto('/')

  const continueButton = page.getByRole('button', { name: /Continue Last Game/i })
  await expect(continueButton).toBeVisible()
  await continueButton.click()
  await expect(continueButton).toBeHidden()
  await expect(page.getByText('Legacy City', { exact: true })).toBeVisible()
  expect(await getTile(page)).toMatchObject({ type: 'ground', building: 'house', direction: 0, level: 1, outputFactor: 1 })
  const credits = await page.evaluate(() => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get('gameState').credits
  })
  expect(credits).toBe(12345)
  expect(unknownIssues(issues)).toEqual([])
})
