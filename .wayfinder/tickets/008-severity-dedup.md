---
id: 8
title: 严重度分级与跨设备重复问题的合并
type: wayfinder:grilling
status: open
assignee:
blocked_by: [7]
parent: map
---

## Question

1. **严重度怎么分**？`error / warning / info` 三级还是两级？哪条规则默认落在哪级？依据是什么 —— 用户影响大小，还是误报率高低
2. **同一个问题在 4 个视口都出现，报告里怎么处理**？
   - 各设备各列一条（报告变 4 倍长）
   - 合并成一条，标注"影响：iPad竖/iPhone"
   - 合并，但每个设备各挂一张截图
3. **同一个问题在多个 URL 出现**（比如全站 footer 的溢出）怎么办？这是最有价值的信号——全站性问题，要不要单独一个"全站问题"区块置顶

依赖 [T7 报告形态](007-report-shape.md)。
