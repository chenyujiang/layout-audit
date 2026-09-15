---
id: 9
title: layout-audit.config.ts 的完整 schema
type: wayfinder:grilling
status: open
assignee:
blocked_by: [3, 4, 5, 6, 7]
parent: map
---

## Question

汇总性 ticket：把前面所有决策落成一份配置文件结构，并定 CLI 覆盖哪些字段。

草稿骨架（待各前置 ticket 填实）：
```ts
{
  name, baseUrl,
  crawl:  { maxDepth, maxPages, include, exclude, samplePerTemplate },
  devices: [...],
  auth:   { statePath, loggedInIndicator: { url, selector } },
  rules:  { horizontalOverflow: {...}, textClipped: {...}, ... },
  ignore: [{ rule, urlPattern, selector }],
  output: { dir, latestSymlink },
  throttle: { delayMs, concurrency }
}
```

要定：
- 配置文件用 `.ts`（有类型提示）还是 `.json`（简单）？`.ts` 要怎么加载
- CLI 只覆盖 `--url` / `--out` 还是更多
- 有没有合理的默认值，让用户只写 `baseUrl` 就能跑

**这是实现前的最后一道闸**：它关掉之后，整张地图就没有待决策项了，剩下的是照方案写代码。
