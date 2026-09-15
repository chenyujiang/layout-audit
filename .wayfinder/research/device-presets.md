---
kind: wayfinder:research
ticket: 003-device-presets
title: 4 个视口的 Playwright device preset 选型
verified_against: playwright v1.63.0 (npm dist-tag `latest`, 2026-09-15)
---

# 4 个视口的 Playwright device preset 选型

## 结论速览

| 槽位 | preset 字符串 | viewport | dPR | browser |
|---|---|---|---|---|
| 电脑端 | `Desktop Chrome` + 覆盖 `viewport: {1920, 1080}` | 1920×1080（覆盖后） | 1 | chromium |
| iPad 竖屏 | `iPad (gen 7)` | 810×1080 | 2 | webkit |
| iPad 横屏 | `iPad (gen 7) landscape` | 1080×810 | 2 | webkit |
| 手机端 | `iPhone 15` | 393×659 | 3 | webkit |

四个名字都是 device registry 里的**精确 key**（大小写、空格、括号照抄）。

---

## 数据来源与版本核实

主源：Playwright 仓库的 device registry 源文件。**注意它在 main 上已经搬过家**：

- 旧路径 `packages/playwright-core/src/server/deviceDescriptorsSource.json` —— 现在 404
- 现路径 **`packages/isomorphic/deviceDescriptorsSource.json`**
  （raw: `https://raw.githubusercontent.com/microsoft/playwright/v1.63.0/packages/isomorphic/deviceDescriptorsSource.json`）

核实动作与结果：

- npm `playwright` dist-tags：`latest = 1.63.0`（`next = 1.64.0-alpha-2026-09-15`）。本项目尚未安装 Playwright，按 1.63.0 选型。
- 逐 key diff `v1.63.0` 与 `main`：**两边都是 207 个 device，key 集合完全一致**，无新增无删除。下面用到的 4 个 key 在 1.63.0 里都存在。
- 唯一的差异是 `userAgent` 里的浏览器版本号（1.63.0 是 `Chrome/153.0.8010.12`，main 已滚到 `Chrome/154.0.8037.0`）。
  → **不要把 UA 字符串硬编码进 config**；每次升级 Playwright，registry 的 UA 会跟着内置浏览器重新生成。永远用展开写法 `...devices['Desktop Chrome']`。

文档源：
- Emulation 指南 — https://playwright.dev/docs/emulation
- `browser.newContext()` 选项 — https://playwright.dev/docs/api/class-browser
- Browsers（WebKit 说明）— https://playwright.dev/docs/browsers
- 系统需求 — https://playwright.dev/docs/intro#system-requirements

---

## 各槽位的完整配置（逐字节摘自 v1.63.0 registry）

### 1. 电脑端

registry 原值：

```json
"Desktop Chrome": {
  "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.8010.12 Safari/537.36",
  "screen":   { "width": 1920, "height": 1080 },
  "viewport": { "width": 1280, "height": 720 },
  "deviceScaleFactor": 1,
  "isMobile": false,
  "hasTouch": false,
  "defaultBrowserType": "chromium"
}
```

**用 preset 还是自定义？—— 两个都要：preset 打底 + viewport 覆盖。**

理由：
- `Desktop Chrome` 的 UA 本来就是 **Windows 桌面版 Chrome 的真实 UA**，正好满足地图里"真实 Chrome UA"的反爬要求。自己手写 UA 迟早过期。
- 但它的 `viewport` 默认只有 **1280×720**，不是 1920×1080。`screen` 才是 1920×1080。ticket 要的 1920×1080 必须显式覆盖。

推荐写法：

```ts
{
  ...devices['Desktop Chrome'],
  viewport: { width: 1920, height: 1080 },  // screen 已经是 1920x1080，无需再动
}
```

不推荐 `Desktop Chrome HiDPI`：它的 `deviceScaleFactor: 2`，截图像素翻 4 倍，对"截图作为证据"的报告体积是纯负担，且 HiDPI 的 `screen` 是 1792×1120（MacBook 尺寸），和 1920 桌面对不上。

可选增强：给 chromium 加 `channel: 'chrome'` 用本机装的真 Chrome，反爬更稳；代价是机器上必须有 Chrome。v1 建议先不加，遇到 Cloudflare（见 T1）再说。

### 2. iPad 竖屏

```json
"iPad (gen 7)": {
  "userAgent": "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1",
  "viewport": { "width": 810, "height": 1080 },
  "deviceScaleFactor": 2,
  "isMobile": true,
  "hasTouch": true,
  "defaultBrowserType": "webkit"
}
```

注意 iPad 系列的 descriptor **没有 `screen` 字段**（只有 iPhone 和 Desktop 有）。没有 `screen` 时 Playwright 让 `window.screen` 回落到 viewport 尺寸。

候选对比：

| preset | viewport | dPR | 落在哪个断点带 |
|---|---|---|---|
| `iPad (gen 6)` | 768×1024 | 2 | 正好压在 768 断点边界上 |
| `iPad Mini` | 768×1024 | 2 | 同上 |
| **`iPad (gen 7)`** | **810×1080** | **2** | **768–1024 平板带中部，安全** |
| `iPad Pro 11` | 834×1194 | 2 | 同带，偏大 |
| `iPad (gen 11)` | 656×944 | 2.5 | **< 768，会触发手机版布局** |

选 `iPad (gen 7)` 的理由：
- 810px 稳稳落在常见 `768px`–`1024px` 平板断点区间的中间，不会因为差 1px 在两套布局之间反复横跳。`iPad (gen 6)` / `iPad Mini` 的 768 正好等于最常用的断点值，`min-width: 768px` 和 `max-width: 768px` 会同时命中，布局体检最容易出假阳性 —— **避开边界值**。
- `iPad (gen 11)` 虽然对应现行在售机型，但它 656 CSS px 的宽度已经掉进手机断点带，和第 4 个槽位（手机 393px）功能重叠，白白浪费一个视口。
- `iPad Pro 11`（834）和 gen 7（810）几乎等价，gen 7 是 Playwright 生态里被引用最多的 iPad preset。

### 3. iPad 横屏

**有一等公民的 landscape 变体，不需要手动翻 viewport。**

registry 的命名约定是 `"<设备名> landscape"`（空格分隔，小写 `landscape`）。207 个 device 里凡有横屏的都成对出现。

```json
"iPad (gen 7) landscape": {
  "userAgent": "…（与竖屏完全相同）…",
  "viewport": { "width": 1080, "height": 810 },
  "deviceScaleFactor": 2,
  "isMobile": true,
  "hasTouch": true,
  "defaultBrowserType": "webkit"
}
```

iPad 的横屏变体就是纯粹的宽高对调（810×1080 → 1080×810），UA 不变。

用 `devices['iPad (gen 7) landscape']`，**不要**自己写 `{...devices['iPad (gen 7)'], viewport:{width:1080,height:810}}`。虽然对 iPad 结果一样，但走 registry 能保证以后 Playwright 调整 descriptor 时自动跟进。

⚠️ 这条"横屏=宽高对调"的规律**只对 iPad 成立，对 iPhone 不成立**（见下）。别在代码里写通用的"翻转 viewport"工具函数。

顺带：`1080×810` 的横屏 iPad 已经进了桌面断点带（>1024），所以三个视口覆盖了 393 / 810 / 1080 / 1920 四个断点带，分布合理。

### 4. 手机端

```json
"iPhone 15": {
  "userAgent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1",
  "screen":   { "width": 393, "height": 852 },
  "viewport": { "width": 393, "height": 659 },
  "deviceScaleFactor": 3,
  "isMobile": true,
  "hasTouch": true,
  "defaultBrowserType": "webkit"
}
```

候选对比：

| preset | screen | viewport | dPR |
|---|---|---|---|
| `iPhone 14` | 390×844 | 390×664 | 3 |
| **`iPhone 15`** | **393×852** | **393×659** | **3** |
| `iPhone 16` | 393×852 | 393×659 | 3 |
| `iPhone 16e` | 390×844 | 390×651 | 3 |
| `iPhone 17` | 402×874 | 402×681 | 3 |

- `iPhone 15` 和 `iPhone 16` 的几何参数**完全一样**（393×659 @3），只有 UA 里的 iOS 版本不同（17_5 vs 18_7）。二选一对布局检测毫无影响；选 `iPhone 15`。想要更新的 UA 就换成 `iPhone 16`，无需改任何阈值。
- `iPhone 14`（390）与 `iPhone 15`（393）差 3px，无实质区别。
- `iPhone 17`（402）稍宽，但 393 是目前最有代表性的主流宽度。

**两个必须记住的坑：**

1. `viewport.height (659) ≠ screen.height (852)`。差的 193px 是 preset 建模的浏览器地址栏/工具栏。**布局断言必须以 `viewport` 为准**，如果拿 `window.screen.height` 去算"首屏"会整整差一屏。`screen` 只影响页面里读到的 `window.screen`。
2. **iPhone 的 landscape 变体不是宽高对调**：`iPhone 15 landscape` 是 `734×343`，不是 852×393 —— 横屏下 Safari 的 UI 占用不同，preset 如实建模了。本项目 4 个槽位里用不到 iPhone 横屏，但别被"翻转就行"的直觉带沟里。

---

## 建议的 config 形态

```ts
import { devices } from '@playwright/test';

export const VIEWPORTS = [
  {
    id: 'desktop',
    label: '电脑端 1920×1080',
    use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } },
  },
  {
    id: 'tablet-portrait',
    label: 'iPad 竖屏 810×1080',
    use: { ...devices['iPad (gen 7)'] },
  },
  {
    id: 'tablet-landscape',
    label: 'iPad 横屏 1080×810',
    use: { ...devices['iPad (gen 7) landscape'] },
  },
  {
    id: 'phone',
    label: 'iPhone 竖屏 393×659',
    use: { ...devices['iPhone 15'] },
  },
];
```

`defaultBrowserType` 已经内嵌在 descriptor 里（chromium / webkit / webkit / webkit），Playwright Test 的 project 会自动按它选浏览器；如果是自己调 `chromium.launch()` / `webkit.launch()` 的裸 API，需要自己读这个字段派发。

启动时建议加一条 **fail-fast 断言**：这 4 个 key 必须在 `devices` 里存在，否则直接报错并打印 Playwright 版本。preset 名是字符串，拼错只会得到 `undefined` 然后静默展开成空对象 —— 那就变成默认 1280×720 桌面，报告全错却不报错，正是地图里明令禁止的"静默产出错误报告"。

```ts
for (const v of VIEWPORTS) { /* 在 devices 里查一遍 key，缺了就 throw */ }
```

---

## WebKit 在 Windows 11 上能不能稳定跑

**能，官方支持。** 但有几条会直接影响布局体检准确度的限制，必须知道。

### 官方支持状态

- 系统需求页明确列出 **Windows 11+ / Windows Server 2019+ / WSL**，且 Playwright 首页声明支持 "Chromium, WebKit and Firefox on **Windows**, Linux and macOS"。本机是 Windows 11 Pro 26200，在支持范围内。
- Playwright 的 WebKit 是从 WebKit main 分支自己编译打补丁的构建，**不是**品牌版 Safari；官方说明 "Playwright doesn't work with the branded version of Safari since it relies on patches"。
- 装完 `npx playwright install webkit` 就能跑，Windows 上不需要额外系统依赖（`install-deps` 是 Linux 专用）。

### 已知限制（按对本项目的影响排序）

1. **字体渲染与真机 Safari 有差异（影响最大）**
   Windows 的 WebKit 构建用 Windows 的字体栈，不是 macOS/iOS 的 CoreText。已知问题：图标字体（icon font）渲染不全或串字、`font-kerning: auto` 不生效（microsoft/playwright#2626）。
   → 对规则 **③ 文本裁切** 和 **⑦ 移动端字号 <12px** 是实打实的假阳性来源：文字量算出来的宽度和真机对不上，"被裁切"的判定会偏。
   → 缓解：WebKit 视口下的文本类规则加更宽的容差；`document.fonts.ready` 必须等（地图里已有这条）；忽略清单要能按 `{rule, urlPattern, selector}` 精确压掉误报（v1 已规划）。

2. **headed 与 headless 渲染结果不一致**
   Chromium 和 WebKit 在有头/无头下截图不完全相同（microsoft/playwright#12683；Firefox 反而一致）。
   → **把无头/有头写死在配置里**，不要让 `layout-audit login`（有头）和跑测试（无头）用不同模式去做同一套断言。登录只负责存 `storageState`，断言一律无头跑。

3. **非 Apple 平台的 WebKit 功能子集更小**
   WebRTC、OffscreenCanvas 等在非 Apple 平台的 WebKit 构建上被禁用，Playwright 自己的 `bootstrap.diff` 还额外关了一些（microsoft/playwright#31017，已有 PR #31831 往文档里补说明）。
   → 对纯布局检测基本无害，但如果目标站有依赖 Canvas/WebRTC 的组件，那块区域可能渲染不出来，从而被 **⑧ 空白塌陷** 误判成布局问题。

4. **媒体编解码器按操作系统不同**
   官方原话："available media codecs vary substantially between Linux, macOS and Windows"，并建议 "for the closest-to-Safari experience you should run WebKit on mac, for example if you do video playback"。
   → 站上的 `<video>` 在 Windows WebKit 里可能不解码，元素尺寸塌成 0 → 触发 **⑥ 图片失真/加载失败** 或 **⑧ 空白塌陷** 的假阳性。建议 v1 就把 `video` 加进默认忽略清单的候选。

5. **`isMobile` 的浏览器支持**
   `browser.newContext()` 文档原话：`isMobile` —— "Whether the `meta viewport` tag is taken into account and touch events are enabled. … Defaults to `false` and **is not supported in Firefox**."
   → **Chromium 和 WebKit 都支持**，本项目的三个 WebKit 视口 `isMobile: true` 有效，`meta viewport` 会被正确解析。只要别把移动视口换到 Firefox 上跑就行。

### 定位

Windows 上的 WebKit 适合当"Safari 引擎的布局近似"，用来抓断点错位、横向溢出、点击目标过小这类**几何**问题是可靠的；用来断言**像素级文字外观**则不可靠。这与本项目"启发式布局断言为主、不做视觉回归 diff"的既定路线正好吻合 —— 不用为此改路线，但要把文本类规则的容差调松一点。

---

## 回答 ticket 的 5 个问题

1. **电脑端用 preset 还是自定义？** → `Desktop Chrome` 打底（拿它的真实 Windows Chrome UA + chromium）+ 显式覆盖 `viewport: {1920, 1080}`。preset 自带的 viewport 只有 1280×720，不覆盖拿不到 1920。
2. **iPad 竖屏哪个 preset？** → **`iPad (gen 7)`**，810×1080 @2，webkit。不选 gen 11（656px 掉进手机带）、不选 gen 6 / Mini（768 正好压断点边界）。
3. **iPad 横屏怎么写？** → 用现成的 **`iPad (gen 7) landscape`**，1080×810。registry 的横屏命名约定是 `"<名字> landscape"`，不需要手动翻 viewport。
4. **手机端哪个 preset？** → **`iPhone 15`**，viewport 393×659（screen 393×852）@3，webkit。`iPhone 16` 几何参数完全相同，只是 UA 更新，可无损替换。
5. **这些 preset 在当前版本里存在吗？** → 是。已逐 key 对比 `v1.63.0` 与 `main` 的 registry：207 个 device，key 集合完全一致，四个都在。唯一变化的是 UA 里的浏览器版本号，所以**用展开语法引用 preset，别抄 UA 字符串**。
