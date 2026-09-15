---
kind: wayfinder:map
title: layout-audit — 通用 URL 布局体检工具 v1
---

# layout-audit — 通用 URL 布局体检工具 v1

## Destination

一个可跑通的 `layout-audit` CLI v1：吃一个站点 URL，自动爬站，在 4 个视口 × 匿名/登录两种权限下做启发式布局检测，产出带红框标注截图的 HTML 报告。首个靶子是 `https://sopersmac.aoiws.co.nz/`（公司客户测试站，已确认授权）。

到达标准：对该站跑一次，产出 `report/<时间戳>/index.html`，里面有匿名与登录两个 tab、每条问题带标注截图。

## Notes

**领域**：前端测试工具 / Playwright / 启发式布局检测。

**执行覆盖**：本 effort **不是纯规划**。地图走到最后要有跑通的实现，而不只是一份 spec。`task` 类型的 ticket 在这里可以包含写代码。

**每个 session 应调用的 skill**：`grilling` + `domain-modeling`（默认）；UI/报告形态的 ticket 调 `prototype`。

**已锁定的前提**（来自 charting session，勿重开）：
- 通用工具，不绑死任何项目；独立 git 仓库 `C:\inetpub\wwwroot\AI\layout-audit`；TypeScript + Playwright + npm
- 检测方式：**启发式布局断言为主**，截图作为证据；**不做**视觉回归基线 diff
- 设备：Playwright 内置 presets，Desktop Chrome / iPad(WebKit, 横+竖) / iPhone(WebKit)
- 权限：匿名 + 登录。登录态由 `layout-audit login <url>` 手动登录一次后存 `auth/<host>.json` 复用
- 登录态有效性**必须**在跑测试前用配置的 `loggedInIndicator` 主动校验，失效即报错，绝不静默产出错误报告
- 爬站：仅同源、depth ≤ 3、maxPages 默认 15、只走 GET、排除 logout/cart/checkout、**按路由模板去重采样**
- 匿名与登录**各爬各的**，两份独立结果，但渲染进同一个 `index.html` 的两个 tab
- 截图稳定化四件套：`networkidle` + 禁用动画/transition + `document.fonts.ready` + 滚动触发懒加载
- 标注：截图前注入 DOM overlay 画红框（总览全页图）+ element screenshot（单条问题特写）
- 规则集 v1：① 横向溢出 ② 元素溢出视口被切 ③ 文本裁切 ⑤ 点击目标 <44px ⑦ 移动端字号 <12px ⑧ 空白塌陷 ⑥ 图片失真/加载失败（编号沿用 charting 时的清单）
- 忽略清单（`{rule, urlPattern, selector}`）与规则阈值可配，v1 就要有
- 输出按时间戳归档 + `report/latest`
- 反爬：串行 + 每页 1–2s 间隔 + 真实 Chrome UA；被 Cloudflare 挑战则请客户加白名单
- 退出码默认 0（体检报告模式），不让 CI 变红

## Decisions so far

<!-- 一行一个已关闭 ticket -->

_（空）_

## Not yet specified

- **会话过期后的重新登录体验**：报错之后怎么把用户引回 `login` 命令；要不要自动拉起有头浏览器
- **Cloudflare 挑战的具体应对**：要等 [T1 站点形态勘察](tickets/001-site-recon.md) 跑完才知道有没有这个问题
- **多站点配置管理**：一个 config 管多个站，还是一站一个 config
- **报告的前后两次对比视图**：时间戳归档已经为它留了路，但对比怎么呈现没想清楚
- **CI 集成**：`--fail-on=error` 的阈值语义，等规则调稳后再谈

## Out of scope

- **视觉回归基线 diff**：Q3 明确选了启发式路线，不做像素对比
- **对比度 / a11y 检测**：超出 layout 范围
- **元素重叠遮挡、固定/粘性元素遮挡**：hit-test 误报率高，v1 不做
- **功能性 e2e**（点击流程、业务逻辑断言）：用户明确"只做页面 layout 的测试"
- **配置选择器自动登录（无人值守）**：v1 只做手动登录存 storageState；CI 场景另开 effort
