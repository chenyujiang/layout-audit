---
id: 1
title: 目标站形态勘察 — sopersmac 是 SPA 吗、Cloudflare 拦不拦 Playwright
type: wayfinder:task
status: open
assignee:
blocked_by: []
parent: map
---

## Question

用 Playwright（真实 Chrome UA、有头）打开 `https://sopersmac.aoiws.co.nz/`，采集后续爬虫与规则设计所依赖的事实：

1. Cloudflare 是否对 Playwright 发起挑战？无头 vs 有头表现是否不同？
2. 是 SSR 多页站还是 SPA？导航链接是真实 `<a href>` 还是 JS 路由？
3. 有没有可访问的 `sitemap.xml`（浏览器里访问，不是 curl）？
4. 站点有哪些路由模板（`/product/*`、`/category/*` …）？大致多少个？
5. 登录入口在哪？登录后有什么可作为 `loggedInIndicator` 的稳定标志？
6. 首页是否有轮播、懒加载图片、骨架屏？（影响截图稳定化策略）

**这是 AFK task**：不做决策，只把事实钉下来，写进 `.wayfinder/research/site-recon.md`。
