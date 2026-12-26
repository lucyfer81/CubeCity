import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

function read(path) {
  return readFileSync(path, 'utf8')
}
function allDependencies() {
  const pkg = JSON.parse(read('package.json'))
  return { ...pkg.dependencies, ...pkg.devDependencies }
}

test('构建不再包含 legacy 插件，浏览器底线与 Vite 8 默认目标一致', () => {
  expect(allDependencies()).not.toHaveProperty('@vitejs/plugin-legacy')
  expect(read('vite.config.js')).not.toMatch(/plugin-legacy|legacy\(/)

  const browserslist = read('.browserslistrc')
  for (const floor of ['chrome >= 111', 'edge >= 111', 'firefox >= 114', 'safari >= 16.4', 'ios_saf >= 16.4'])
    expect(browserslist).toContain(floor)
  expect(browserslist).not.toMatch(/last \d+ versions|>\s*0\.\d+%/)
})

test('vite.config.js 不含 partytown，也不依赖 __dirname', () => {
  expect(allDependencies()).not.toHaveProperty('@builder.io/partytown')
  const config = read('vite.config.js')
  expect(config).not.toMatch(/partytown|__dirname/)
  expect(config).toContain('import.meta.dirname')
})
