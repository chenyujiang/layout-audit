---
id: 5
title: 爬虫的路由模板去重与采样算法
type: wayfinder:grilling
status: open
assignee:
blocked_by: [1]
parent: map
---

## Question

地图已定"按路由模板去重采样"，但算法没定。`/product/123` 和 `/product/456` 布局相同，测一个就够；`/product/123` 和 `/category/shoes` 不同，都要测。

要定：
1. **怎么把 URL 归一成模板**？候选：路径段是纯数字/uuid/slug 就替换成 `*`；按路径段数 + 首段分组；从 DOM 结构指纹反推（更准但更贵）
2. **每个模板采样几个**？固定 N，还是按模板下 URL 数量按比例
3. **query string 怎么办**？`?page=2`、`?color=red` 是同一模板吗
4. **maxPages=15 的预算怎么在模板间分配**？先广度覆盖所有模板各 1 个，再补深度？

依赖 [T1 站点形态勘察](001-site-recon.md) 给出真实路由形态。
