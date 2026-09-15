---
id: 3
title: 确定 4 个视口用哪些 Playwright device preset
type: wayfinder:research
status: open
assignee:
blocked_by: []
parent: map
---

## Question

查 Playwright 官方 device registry，确定 4 个视口的确切 preset 名与配置：

1. 电脑端 — 用 preset 还是自定义 `viewport: 1920x1080` + Chromium？
2. iPad 竖屏 — 哪个 preset（`iPad (gen 7)`? `iPad Pro 11`?），走 WebKit
3. iPad 横屏 — preset 的 `landscape` 变体叫什么，还是要手动翻转 viewport
4. 手机端 — 哪个 preset（`iPhone 14`? `iPhone 15`?），走 WebKit

同时确认：这些 preset 在当前安装的 Playwright 版本里确实存在；WebKit 在 Windows 上跑是否有已知限制。

产出写进 `.wayfinder/research/device-presets.md`。
