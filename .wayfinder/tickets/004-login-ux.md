---
id: 4
title: `layout-audit login` 怎么知道用户登完了
type: wayfinder:grilling
status: open
assignee:
blocked_by: []
parent: map
---

## Question

手动登录流程的交互设计。工具弹出有头浏览器让用户自己登录，然后要把 storageState 存下来 —— 但**何时存**？

候选：
- **A**：用户在终端按回车，工具才 dump storageState
- **B**：工具轮询 `loggedInIndicator`，检测到就自动存并关闭浏览器
- **C**：两者都要（先自动检测，超时则回落到按回车）

牵连问题：
- `loggedInIndicator` 是登录态校验用的（见地图 Notes），能否复用于 login 流程？如果能，那 `login` 就依赖 config 已写好 —— 鸡生蛋问题怎么破？
- storageState 存 `auth/<host>.json`，host 从哪来（URL 解析 vs 配置里的 name）？
- localStorage 里的 token 也要存吗（`storageState` 默认包含 origins 的 localStorage）？
