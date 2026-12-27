import antfu from '@antfu/eslint-config'

export default antfu({
  ignores: ['node_modules', 'node_modules/**', '.pnp', '.pnp/**', '.pnp.js', '**/.pnp.js/**', 'coverage', 'coverage/**', 'test-results/', 'test-results/**/', 'playwright-report/', 'playwright-report/**/', 'playwright/.cache/', 'playwright/.cache/**/', 'dist', 'dist/**', 'high-level-dependencies.html', '**/high-level-dependencies.html/**', '.DS_Store', '**/.DS_Store/**', '*.pem', '**/*.pem/**', 'npm-debug.log*', '**/npm-debug.log*/**', 'yarn-debug.log*', '**/yarn-debug.log*/**', 'yarn-error.log*', '**/yarn-error.log*/**', '.pnpm-debug.log*', '**/.pnpm-debug.log*/**', '.env*.local', '**/.env*.local/**', '.vercel', '**/.vercel/**',
    // 文档内的伪代码块与静态资源数据不参与 JS lint
    'docs/**', 'public/**'],
  // Antfu 10 新增换行偏好；保持阶段 3.5 的格式，不重排源码。
  rules: { 'antfu/reasonable-newline': 'off' },
  perfectionist: {
    overrides: {
      // Perfectionist 5 默认把 @/ 单独归组；沿用原来的排序，避免移动有副作用的导入。
      'perfectionist/sort-imports': ['error', {
        groups: [
          'type-import',
          ['type-parent', 'type-sibling', 'type-index', 'type-internal'],
          'value-builtin',
          'value-external',
          'value-internal',
          ['value-parent', 'value-sibling', 'value-index'],
          'side-effect',
          'ts-equals-import',
          'unknown',
        ],
        internalPattern: ['^~/.+'],
        newlinesBetween: 'ignore',
        newlinesInside: 'ignore',
        order: 'asc',
        type: 'natural',
      }],
    },
  },
})
