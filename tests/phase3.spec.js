import { existsSync, readdirSync, readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

/**
 * 阶段 3 样式层升级（docs/ROADMAP.md）：Tailwind 3 → 4。
 * 钉住升级决策与三个工具没能自动处理、靠对比构建产物才发现的回归点。
 */

function read(path) {
  return readFileSync(path, 'utf8')
}
function allDependencies() {
  const pkg = JSON.parse(read('package.json'))
  return { ...pkg.dependencies, ...pkg.devDependencies }
}
function vueFiles() {
  return readdirSync('src', { recursive: true }).filter(file => file.endsWith('.vue')).map(file => `src/${file}`)
}
/** 提取 class="..." 的属性值，Vue 模板与 i18n JSON（内嵌 \" ）两种写法都覆盖 */
function classAttrValues(text) {
  return [...text.matchAll(/class=\\?"(.*?)\\?"/gs)].map(match => match[1])
}

test('Tailwind 4 经 @tailwindcss/vite 编译，v3 的配置文件与 postcss 链已清理', () => {
  const deps = allDependencies()
  expect(deps.tailwindcss).toMatch(/^\^4\./)
  expect(deps['@tailwindcss/vite']).toMatch(/^\^4\./)
  // nesting / 厂商前缀由 v4 内置，压缩与降级由 Vite 8 的 Lightning CSS 负责
  for (const pkg of ['autoprefixer', 'cssnano', 'postcss-import', 'postcss'])
    expect(deps, pkg).not.toHaveProperty(pkg)

  expect(existsSync('tailwind.config.cjs')).toBe(false)
  expect(existsSync('postcss.config.cjs')).toBe(false)
  expect(read('vite.config.js')).toMatch(/@tailwindcss\/vite/)
  // v4 依赖 Firefox 128 才支持的 @property 来隔离 --tw-* 变量的继承，无法降级
  expect(read('.browserslistrc')).toMatch(/^firefox >= 128$/m)
  // prettier 的类名排序在 v4 下要靠 CSS 入口加载主题
  expect(JSON.parse(read('.prettierrc')).tailwindStylesheet).toBe('./src/css/global.css')
})

test('设计 token 迁到 CSS-first：静态值进 @theme，引用 :root 运行时变量的进 @theme inline', () => {
  const css = read('src/css/global.css')
  expect(css).not.toMatch(/@tailwind\s/)
  const [, theme] = css.match(/\n@theme \{([^}]*)\}/) ?? []
  const [, inline] = css.match(/@theme inline \{([^}]*)\}/) ?? []
  expect(theme).toContain('--color-industrial-yellow: #ffb800')
  expect(theme).toContain('--font-industrial:')
  expect(theme).toContain('--shadow-industrial:')
  // 非 inline 的 var() 引用会解析成 :root 上的快照，失去按作用域覆盖的能力
  expect(theme).not.toContain('var(--')
  for (const token of ['--color-primary', '--color-accent-primary-state'])
    expect(inline).toContain(`${token}: var(`)

  // v4 的 text-* 行高是无量纲比率，乘 font-size 后的浮点误差会让每行矮 1/64px，
  // 顶栏/底栏累积后 canvas 落到非整数坐标（smoke 截图基线 440 → 441）。保持 v3 的绝对值。
  expect(theme).toContain('--text-sm--line-height: 1.25rem')
})

test('v4 已删除/改名的类不再出现，内容来源收敛为 src + index.html + i18n', () => {
  const css = read('src/css/global.css')
  expect(css).toContain(`@import 'tailwindcss' source('..');`)
  expect(css).toContain(`@source '../../index.html'`)
  // i18n 文案内嵌的 <kbd class="..."> 不在模板里，不显式注册就不会生成
  expect(css).toContain(`@source '../assets/i18n'`)

  const sources = [...vueFiles(), 'src/assets/i18n/zh.json', 'src/assets/i18n/en.json']
  for (const file of sources) {
    const text = read(file)
    // bg-opacity-* 在 v4 不存在，须写成颜色修饰符 bg-black/60
    expect(text, file).not.toMatch(/\b(?:bg|text|border|ring)-opacity-\d+/)
    // 裸 rounded 在 v4 不是工具类（v3 的 rounded = v4 的 rounded-sm）
    for (const value of classAttrValues(text))
      expect(value, `${file}: [${value}]`).not.toMatch(/(^|\s)rounded(\s|$)/)
    expect(text, file).not.toMatch(/bg-gradient-to-|outline-none|flex-shrink-0/)
  }
})

test('dev server 产物是 v4 结构，且 i18n 里的类确实被生成', async ({ request }) => {
  const response = await request.get('/src/css/global.css')
  expect(response.ok()).toBe(true)
  const module = await response.text()
  expect(module).toContain('tailwindcss v4')
  expect(module).toContain('@layer theme, base, components, utilities')
  // 这两个类只出现在 i18n 文案里
  for (const selector of ['.bg-blue-500', '.bg-red-700'])
    expect(module).toContain(selector)
})
