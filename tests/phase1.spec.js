import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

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
    expect(source, file).toContain('import * as CANNON from \'cannon-es\'')
  }
})

test('src 内 three 导入不使用 examples/jsm 或 src 深层路径', () => {
  const files = readdirSync('src', { recursive: true })
    .filter(file => /\.(?:js|vue)$/.test(String(file)))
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
    const store = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('gameState')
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
