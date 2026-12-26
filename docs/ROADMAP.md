# Fork 技术栈升级与功能开发路线图

> by: lucyfer81
> 日期: 2026-12-26
> 基线: fork 自 hexianWeb/CubeCity @ 0191f51（2025-10-28，上游已停更）

## 1. 背景与结论

上游项目 2025-10 之后停止代码维护，技术栈落后约 14 个月。本路线图基于对依赖版本、上游 39 个 issue 的逐一核查，以及本仓库代码验证，给出**按层穿插**的执行顺序：既不"先全部升级再开发"，也不"先做完功能再升级"。

**核心原则：待办分属不同层，逻辑层的活儿随时可做，样式/渲染层的活儿必须等对应升级完成后再做，否则双倍返工。**

## 2. 技术栈现状盘点

### 2.1 需要升级的依赖

| 依赖 | 当前（锁定） | 最新（2026-12） | 说明 |
| --- | --- | --- | --- |
| `cannon` | 0.6.2 | **已废弃** | 唯一废弃级：原版 2015 年起无维护。迁移到社区 fork `cannon-es@0.20`（API 兼容）或 `rapier`。使用点：`src/js/world/physics-world.js`、`text-mesh.js` |
| `vite` | 5.4.11 | 8.4.6 | 落后 3 个大版本；Vite 8 ESM-only、优化器 Rolldown，要求 Node ≥20.19。连带 `@vitejs/plugin-vue` 5→6、`@vitejs/plugin-legacy` 5→8 |
| `tailwindcss` | 3.4.17 | 4.3.5 | v4 架构重写（CSS-first + `@tailwindcss/vite`），可删 `tailwind.config.cjs` 与 postcss 链中的 `tailwindcss/nesting`、`autoprefixer` |
| `pinia` | 3.0.3 | 4.1.1 | 落后 1 个大版本 |
| `sass` | 1.83.0 | 2.3.0 | 源码无已弃用 `@import`，迁移成本低 |
| `@playwright/test` | 1.49.1 | 1.66.1 | — |
| `@antfu/eslint-config` / `eslint` | 4.10 / 9.x | 10.0 / 10.x | — |
| `three` | 0.172.0 | 0.188.0 | 按月发版无 LTS；r182 重做阴影系统（`PCFSoftShadowMap` 在 WebGLRenderer 上已弃用，本项目 `renderer.js` 正在使用），r185+ 有 clustered lighting 等 WebGPU 能力 |

### 2.2 健康、无需动的部分

- `vue@3.5.x`、`vue-i18n@11`、`mitt`、`husky@9`、`tweakpane@4`、`postcss@8` 均为当前大版本
- `gsap`、`countup.js` 只差 minor

### 2.3 工程问题（不属于版本过时，但优先处理）

1. **无测试**：`playwright.config.js` 指向 `./tests`，目录不存在（模板遗留）。`test:*` 脚本实际不可用——升级无回归安全网
2. 双 lockfile 混用（`yarn.lock` + `pnpm-lock.yaml`），应删一留一
3. `"vue": "3"` 裸 major 版本 spec，应写 `^3.5.x`
4. `@vitejs/plugin-legacy` 对纯 WebGL 游戏收益极低（Vue 3 本身不支持 IE11），建议砍掉并收紧 browserslist
5. `partytown` 模板遗留：`vite.config.js` 仍在生成 `dist/~partytown`，但代码零引用
6. `typescript` 为幽灵依赖：全项目无 `.ts` 文件，可移除

## 3. 上游 issue 筛选结果

对上游 39 个 issue 逐一核查并结合本地代码验证，有效项如下：

### 3.1 仍有效的 Bug

| # | 问题 | 代码证据 | 修复成本 |
| --- | --- | --- | --- |
| #37 | 建造侧栏价格标签用了电力图标 | `BuildingSidebar.vue:97` 显示 `cost` 却硬编码 `⚡`（应为 `💰`；`BuildingDetail.vue` 映射正确，仅侧栏有问题） | 一行 |
| #38 | 拆除道路后建筑失邻仍正常运转 | `interactor/utils.js:13` `canPlaceBuilding` 建造时校验邻路（风电/公园豁免，`handlers.js:47` 文案佐证），但 `confirmDemolish`（`handlers.js:207`）无联动复检 | 中等，涉及规则设计 |

注：#38 本质是"半成品规则"，修复它 = 打通"道路连通性"玩法地基，可与新玩法一次完成。

### 3.2 有效的功能请求

| # | 内容 | 备注 |
| --- | --- | --- |
| #14 | 动态事件系统（经济危机、移民潮、能源短缺等） | 作者 roadmap 首位（TD.md） |
| #12 | 动态经济 + 失败条件（连续负债/人口归零/污染爆表） | 同上 |
| #35 + #31 | 移动端适配（呼声最高） | 有现成参考：`wendao2004/CubeCity` 的 `mobile-style` 分支已做适配，可 cherry-pick |
| #25 | 风电样条线特效 | 纯视觉增强，项目已有 shader 基础（`src/shaders/`） |
| #19 | Pinia store 分层重构 | 内部工程优化，非用户价值 |

### 3.3 不跟进

- #39 多人在线改造：与单机定位冲突，上游已关闭
- #32 / #41：第三方 fork 推广与致谢
- 其余 30 个已关闭 issue 均在 2025-07~08 活跃期伴随代码修复，最终版已生效

## 4. 分层原则

| 层 | 涉及目录 | 与升级的关系 |
| --- | --- | --- |
| 游戏逻辑层 | `src/stores/`、`src/hooks/`、`src/js/tools/interactor/` | 纯 JS，**不受**框架版本影响，随时可做 |
| 构建层 | `vite.config.js`、插件、lockfile | 升级独立于业务代码 |
| 样式层 | `src/components/*.vue`、Tailwind 配置 | 移动端适配与 Tailwind 4 迁移都重写样式，**强耦合** |
| 渲染层 | `src/js/renderer.js`、`src/js/world/environment.js`、`src/shaders/` | 样条线/昼夜/Bloom 应写在新 three 上，**强耦合** |
| 状态层 | `src/stores/useGameState.js` | pinia 分层（#19）与 pinia 3→4 升级相邻安排 |

## 5. 执行路线图

```
阶段 0（半天）  建安全网
阶段 1（1 天）  低风险升级 + 顺手 bug
阶段 2（1-2 天）构建层升级
阶段 3（1 天）  样式层升级
阶段 4（正餐）  玩法开发
阶段 5（闲时）  内部优化
```

### 阶段 0：建回归安全网（半天）

- 安装依赖（定 pnpm 为唯一包管理器，删 `yarn.lock`），`pnpm dev` 跑通
- 写一个最小 Playwright smoke：打开页面 → 建造一个建筑 → 刷新验证存档恢复。这是后续所有变更的回归底线
- 可选：补 CI（GitHub Actions 跑 lint + smoke）

### 阶段 1：低风险升级 + 顺手修复（1 天）

- **#37**：`BuildingSidebar.vue:97` `⚡` → `💰`（一行）
- `cannon` → `cannon-es`（API 兼容，改动 import 即可）
- `three` 0.172 → 0.188：改动集中在 `renderer.js` / `environment.js`，顺带把 `PCFSoftShadowMap` 换成新版 `PCFShadowMap`（阴影质量亦提升）
- 每步跑阶段 0 的 smoke 验证

### 阶段 2：构建层升级（1-2 天）

- Vite 5 → 8（可用 `rolldown-vite` 在 Vite 7 语义上过渡验证）+ `@vitejs/plugin-vue`、`@vitejs/plugin-legacy` 配套
- 顺手清理：砍 legacy 插件 + 收紧 browserslist、删 partytown、删幽灵 typescript、`"vue"` 版本 spec 修正

### 阶段 3：样式层升级（1 天）

- Tailwind 3 → 4：CSS-first 配置 + `@tailwindcss/vite` 插件，删除 `tailwind.config.cjs` 与 postcss 中的 tailwind 链

### 阶段 4：玩法开发（正餐，按序）

1. **#38 + 道路连通性**：拆路复检 + 建筑产出与邻路挂钩（bug 修复即玩法地基）
2. **#14 事件系统**：随机事件卡，与现有设施强耦合
3. **移动端适配**：在 Tailwind 4 上参考 `wendao2004/CubeCity` 的 `mobile-style` 分支
4. **视觉三件套**：Bloom 后期处理链（当前最大空白，卡通风格提升最明显）→ 昼夜循环（`gameDay` 接太阳角度）→ #25 风电样条线
5. **#12** 动态经济与失败条件

### 阶段 5：内部优化（闲时）

- #19 pinia store 分层（与 pinia 3→4 升级同批）
- sass 2.x、Playwright、eslint 10 / @antfu config 10 小步跟进

## 6. 决策依据

**为什么不"先全升级再开发"**：纯升级 4-5 天无任何玩家可见价值，动力容易断；无测试网情况下大爆炸式升级排查面太大，拆成阶段 1/2/3 三个独立变更，坏了知道是谁的锅。

**为什么不"先做完功能再升级"**：移动端（大量 CSS）与视觉（shader/阴影）恰恰是最依赖新栈的两项，先做必返工；three 拖着不升会让后续每个视觉功能放大迁移 diff。

**例外通道**：#37 / #38 / #14 属于逻辑层，不受升级影响，等不及阶段 4 可提前插入阶段 1 之后做。

## 7. 常用命令备忘

```bash
pnpm install          # 安装依赖（postinstall 会跑 husky & playwright install）
pnpm dev              # 本地开发（--host）
pnpm build            # 构建
npx playwright test   # smoke / 回归（阶段 0 落地后）
pnpm lint:fix         # 代码风格
```

> 提交规范：commitlint 强制 conventional commits（`feat:` / `fix:` / `chore:` …）。

## 8. 文档同步动作（随阶段执行）

文档随代码腐化的风险已发生过一次（PRD 虚标完成状态、开发指南引用不存在的测试命令）。为避免再次发生，各阶段收尾时定向检查并更新受影响文档：

| 时机 | 动作 | 状态 |
| --- | --- | --- |
| 本次 | 修正 `PRD.md` 排行榜状态虚标（【部分已完成】→【未开始】）；`新手开发指南.md` 测试小节标注建设中、技术栈表改为引用 `package.json` | ✅ 已执行（2026-12-26） |
| 阶段 1 | three/cannon 升级后核对 `新手开发指南.md`、`TD.md` 中的引擎与阴影 API 描述 | 待办 |
| 阶段 2 | 更新 `新手开发指南.md` 构建章节（Vite 8、legacy/partytown/幽灵 TS 移除） | 待办 |
| 阶段 3 | 更新 Tailwind 4 相关描述（CSS-first 配置方式变更） | 待办 |
| 阶段 4 | 新玩法落地后回写 `PRD.md` 功能状态与 `TD.md` 设计实现情况 | 待办 |
