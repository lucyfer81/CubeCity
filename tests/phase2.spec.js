import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

function read(path) {
  return readFileSync(path, 'utf8')
}
function allDependencies() {
  const pkg = JSON.parse(read('package.json'))
  return { ...pkg.dependencies, ...pkg.devDependencies }
}

test('构建不再包含 legacy 插件，浏览器底线对齐 Vite 8 默认目标', () => {
  expect(allDependencies()).not.toHaveProperty('@vitejs/plugin-legacy')
  expect(read('vite.config.js')).not.toMatch(/plugin-legacy|legacy\(/)

  // Vite 8 默认 firefox 为 114，阶段 3 起 firefox 取 Tailwind 4 的底线 128（见 .browserslistrc）
  const browserslist = read('.browserslistrc')
  for (const floor of ['chrome >= 111', 'edge >= 111', 'firefox >= 128', 'safari >= 16.4', 'ios_saf >= 16.4'])
    expect(browserslist).toContain(floor)
  expect(browserslist).not.toMatch(/last \d+ versions|>\s*0\.\d+%/)
})

test('vite.config.js 不含 partytown，也不依赖 __dirname', () => {
  expect(allDependencies()).not.toHaveProperty('@builder.io/partytown')
  const config = read('vite.config.js')
  expect(config).not.toMatch(/partytown|__dirname/)
  expect(config).toContain('import.meta.dirname')
})

test('Vite 8 提供 Oxc 转换 API（vite-plugin-glsl 1.6 在 Vite 8 下的执行路径）', async () => {
  const vite = await import('vite')
  expect(vite.version).toMatch(/^8\./)
  expect(typeof vite.transformWithOxc).toBe('function')
})

test('vite-plugin-glsl 解析 shader 的 #include 并保留 three 运行时 chunk', async ({ request }) => {
  // halftone/fragment.glsl 是唯一使用自定义 #include 的 shader，且未被任何 JS 引用，
  // 需直接向 dev server 请求转换结果（?import 让 Vite 走模块转换，否则原样返回静态文件）
  const response = await request.get('/src/shaders/halftone/fragment.glsl?import')
  expect(response.ok()).toBe(true)
  const module = await response.text()
  expect(module).toContain('vec3 ambientLight(vec3 lightColor, float lightIntensity)')
  expect(module).toContain('vec3 directionalLight(vec3 lightColor, float lightIntensity, vec3 normal')
  expect(module).not.toContain('#include ../includes/')
  expect(module).toContain('#include <tonemapping_fragment>')
})

test('sources.js 用到的资源类型都有加载分支，且 resources.js 不含未使用的加载器', async () => {
  const { default: sources } = await import('../src/js/sources.js')
  const usedTypes = [...new Set(sources.map(source => source.type))].sort()
  expect(usedTypes).toEqual(['cubeTexture', 'gltfModel', 'texture'])

  const resources = read('src/js/utils/resources.js')
  const handledTypes = [...resources.matchAll(/case '([^']+)':/g)].map(match => match[1]).sort()
  expect(handledTypes).toEqual(usedTypes)

  expect(resources).toMatch(/from 'three\/addons\/loaders\/GLTFLoader\.js'/)
  expect(resources).not.toMatch(/loaders\/(?!GLTFLoader\.js)[A-Za-z0-9]+\.js'/)
  expect(resources).not.toMatch(/gstatic\.com|unpkg\.com/)
})

test('package.json 无幽灵 typescript，vue 使用带补丁位的范围版本', () => {
  const pkg = JSON.parse(read('package.json'))
  expect({ ...pkg.dependencies, ...pkg.devDependencies }).not.toHaveProperty('typescript')
  expect(pkg.dependencies.vue).toMatch(/^\^3\.\d+\.\d+$/)
})
