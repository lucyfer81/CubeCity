import { readFileSync } from 'node:fs'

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
