---
id: 6
title: 规则引擎架构与 7 条规则的判定逻辑
type: wayfinder:prototype
status: open
assignee:
blocked_by: [1, 2]
parent: map
---

## Question

整个工具的核心。要定：

1. **规则在哪执行**？全部在 `page.evaluate()` 里跑 DOM 查询（快、能拿元素坐标），还是部分在 Node 侧
2. **一条"问题"（Finding）的数据结构长什么样**？至少要有 `rule`、`selector`、`boundingBox`、`message`、`severity`、`url`、`device`、`authMode`。这个结构是报告、忽略清单、标注三处的公共契约 —— **它定错了，后面三个 ticket 全要返工**
3. **7 条规则各自的判定与默认阈值**：
   - ① 横向溢出：`documentElement.scrollWidth > clientWidth`，以及找出是哪个元素撑宽的
   - ② 元素溢出视口被切
   - ③ 文本裁切：`scrollHeight > clientHeight` 且 overflow 非 visible
   - ⑤ 点击目标 < 44×44（仅移动/平板）
   - ⑥ 图片宽高比失真（`naturalWidth/Height` vs 渲染尺寸）/ 加载失败
   - ⑦ 移动端字号 < 12px
   - ⑧ 空白塌陷（容器高度 0 / 内容不可见）—— **误报率最高，阈值要最保守**
4. **忽略清单的匹配语义**：`{rule, urlPattern, selector}` 三者是 AND？selector 匹配是元素自身还是祖先链？

**prototype**：在 [T1](001-site-recon.md) 的真实页面上把这几条规则写成一次性脚本跑跑看，用真实误报率来定阈值，而不是拍脑袋。
