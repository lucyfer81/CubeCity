export const PLACE_TILE = { x: 1, y: 1, building: 'house' }

/**
 * 已知存量/环境噪音白名单（逐条精确匹配，不得放宽成任意 warn 都放行）：
 * - software WebGL 弃用、GL Driver Message：headless 软件渲染的 Chromium 提示，与本仓库代码无关
 * - [intlify] Detected HTML：引导文案里有意包含 <kbd> 标签，vue-i18n 的安全提醒，存量行为
 * 目的是拦截升级引入的新警告（如 three 弃用 console.warn），而非消灭所有输出。
 */
export const KNOWN_ISSUE_PATTERNS = [
  /Automatic fallback to software WebGL has been deprecated/,
  /GL Driver Message \(OpenGL, Performance/,
  /\[intlify\] Detected HTML in /,
]

export function unknownIssues(issues) {
  return issues.filter(issue => !KNOWN_ISSUE_PATTERNS.some(pattern => pattern.test(issue)))
}

/** 在页面上下文中获取 gameState store 实例（Vue 3 根实例挂在 #app.__vue_app__ 上） */
export function getTile(page) {
  return page.evaluate(({ x, y }) => {
    const app = document.querySelector('#app').__vue_app__
    const store = app.config.globalProperties.$pinia._s.get('gameState')
    return store.getTile(x, y)
  }, PLACE_TILE)
}

/** 通过 Pinia action 建造（合并 patch 语义与 interactor/handlers.js 的 handleBuildMode 一致） */
export function placeBuilding(page) {
  return page.evaluate(({ x, y, building }) => {
    const app = document.querySelector('#app').__vue_app__
    const store = app.config.globalProperties.$pinia._s.get('gameState')
    store.setTile(x, y, {
      type: 'ground',
      building,
      direction: 0,
      level: 1,
      outputFactor: 1,
    })
  }, PLACE_TILE)
}
