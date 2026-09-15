---
id: 7
title: HTML 报告的形态
type: wayfinder:prototype
status: open
assignee:
blocked_by: [6]
parent: map
---

## Question

用假数据先造一个 HTML 报告给人看，定形态：

- 顶部两个 tab（匿名 / 登录），tab 内怎么组织？按 URL 分组再按设备，还是按设备分组再按 URL
- 每条问题怎么展示：规则名 + 说明 + 元素特写截图 + 跳到全页标注图
- 全页标注图（带红框序号）放哪，怎么和问题列表联动
- 单文件 HTML（截图 base64 内联）还是 HTML + `screenshots/` 目录
- 需不需要按规则/设备筛选

依赖 [T6 规则引擎](006-rule-engine.md) 定下的 Finding 数据结构。
