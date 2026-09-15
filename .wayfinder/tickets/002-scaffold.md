---
id: 2
title: 项目脚手架 — TypeScript + Playwright + npm 初始化
type: wayfinder:task
status: open
assignee:
blocked_by: []
parent: map
---

## Question

把 `layout-audit` 仓库从空目录变成能跑 `npm run dev` 的 TS 项目：

- `npm init`、TS 配置、`tsx` 或等价的开发运行方式
- 安装 Playwright 并 `npx playwright install chromium webkit`
- CLI 入口骨架（`layout-audit crawl` / `layout-audit login` 两个子命令，先只打印参数）
- `.gitignore`（`node_modules`、`auth/`、`report/`）—— **`auth/` 存的是真实会话 cookie，绝不能进 git**
- 首次 commit

**AFK task**，无决策。
