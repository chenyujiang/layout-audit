---
kind: wayfinder:research
ticket: 003-device-presets
title: Playwright device presets for the four viewports
verified_against: playwright v1.63.0 (npm dist-tag `latest`, 2026-09-15)
---

# Playwright device presets for the four viewports

## Summary

| Slot | Preset string | Viewport | dPR | Browser |
|---|---|---|---|---|
| Desktop | `Desktop Chrome` + override `viewport: {1920, 1080}` | 1920×1080 (after override) | 1 | chromium |
| iPad portrait | `iPad (gen 7)` | 810×1080 | 2 | webkit |
| iPad landscape | `iPad (gen 7) landscape` | 1080×810 | 2 | webkit |
| Phone | `iPhone 15` | 393×659 | 3 | webkit |

All four names are **exact keys** in the device registry (copy the casing, spaces and parentheses verbatim).

---

## Sources and version verification

Primary source: the device registry source file in the Playwright repo. **Note it has moved on `main`:**

- Old path `packages/playwright-core/src/server/deviceDescriptorsSource.json` — now 404
- Current path **`packages/isomorphic/deviceDescriptorsSource.json`**
  (raw: `https://raw.githubusercontent.com/microsoft/playwright/v1.63.0/packages/isomorphic/deviceDescriptorsSource.json`)

What was verified:

- npm `playwright` dist-tags: `latest = 1.63.0` (`next = 1.64.0-alpha-2026-09-15`). Playwright is not yet installed in this project, so the selection targets 1.63.0.
- Key-by-key diff of `v1.63.0` against `main`: **both contain 207 devices with identical key sets**, nothing added or removed. All four keys used below exist in 1.63.0.
- The only delta is the browser version number inside `userAgent` (1.63.0 ships `Chrome/153.0.8010.12`; `main` has rolled to `Chrome/154.0.8037.0`).
  → **Never hardcode the UA string into config.** The registry's UA is regenerated alongside the bundled browser on every Playwright upgrade. Always reference presets via spread: `...devices['Desktop Chrome']`.

Documentation sources:
- Emulation guide — https://playwright.dev/docs/emulation
- `browser.newContext()` options — https://playwright.dev/docs/api/class-browser
- Browsers (WebKit notes) — https://playwright.dev/docs/browsers
- System requirements — https://playwright.dev/docs/intro#system-requirements

---

## Full config per slot (quoted verbatim from the v1.63.0 registry)

### 1. Desktop

Registry value:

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

**Preset or custom? Both: preset as the base, viewport overridden.**

Why:
- `Desktop Chrome`'s UA is already the **real Windows desktop Chrome UA**, which satisfies the map's "real Chrome UA" anti-bot requirement. A hand-written UA will go stale.
- But its default `viewport` is only **1280×720**, not 1920×1080 — 1920×1080 is the `screen`. The 1920×1080 the ticket asks for must be set explicitly.

Recommended:

```ts
{
  ...devices['Desktop Chrome'],
  viewport: { width: 1920, height: 1080 },  // screen is already 1920x1080; leave it alone
}
```

`Desktop Chrome HiDPI` is not recommended: its `deviceScaleFactor: 2` quadruples screenshot pixels, which is dead weight for a report that uses screenshots as evidence, and its `screen` is 1792×1120 (a MacBook size) which doesn't line up with a 1920 desktop.

Optional hardening: add `channel: 'chrome'` to use the locally installed real Chrome for better anti-bot resilience, at the cost of requiring Chrome on the machine. Recommend leaving it off for v1 and revisiting if Cloudflare pushes back (see the site-recon ticket).

### 2. iPad portrait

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

Note that iPad descriptors have **no `screen` field** (only iPhone and Desktop do). Without `screen`, Playwright falls back to making `window.screen` match the viewport.

Candidates compared:

| Preset | Viewport | dPR | Breakpoint band |
|---|---|---|---|
| `iPad (gen 6)` | 768×1024 | 2 | Sits exactly on the 768 boundary |
| `iPad Mini` | 768×1024 | 2 | Same |
| **`iPad (gen 7)`** | **810×1080** | **2** | **Mid 768–1024 tablet band — safe** |
| `iPad Pro 11` | 834×1194 | 2 | Same band, slightly larger |
| `iPad (gen 11)` | 656×944 | 2.5 | **< 768, triggers the phone layout** |

Why `iPad (gen 7)`:
- 810px sits comfortably in the middle of the common `768px`–`1024px` tablet band, so a 1px difference won't flip it between two layouts. `iPad (gen 6)` / `iPad Mini` at 768 land exactly on the single most common breakpoint value, where `min-width: 768px` and `max-width: 768px` both match — a prime source of false positives for a layout audit. **Avoid boundary values.**
- `iPad (gen 11)` matches a currently shipping model, but its 656 CSS px width has already dropped into the phone band, duplicating slot 4 (phone, 393px) and wasting a viewport.
- `iPad Pro 11` (834) and gen 7 (810) are near-equivalent; gen 7 is the most widely referenced iPad preset in the Playwright ecosystem.

### 3. iPad landscape

**First-class landscape variants exist; no manual viewport flipping needed.**

The registry naming convention is `"<device name> landscape"` (space-separated, lowercase `landscape`). Of the 207 devices, every one with a landscape orientation appears as a pair.

```json
"iPad (gen 7) landscape": {
  "userAgent": "…(identical to portrait)…",
  "viewport": { "width": 1080, "height": 810 },
  "deviceScaleFactor": 2,
  "isMobile": true,
  "hasTouch": true,
  "defaultBrowserType": "webkit"
}
```

For iPad, the landscape variant is a pure width/height swap (810×1080 → 1080×810) with an unchanged UA.

Use `devices['iPad (gen 7) landscape']`; do **not** write `{...devices['iPad (gen 7)'], viewport:{width:1080,height:810}}`. The result is identical for iPad today, but going through the registry means future descriptor changes are picked up automatically.

⚠️ The "landscape = swapped dimensions" rule **holds only for iPad, not for iPhone** (see below). Do not write a generic "flip the viewport" helper.

Incidentally, the 1080×810 landscape iPad is already in the desktop band (>1024), so the four viewports cover the 393 / 810 / 1080 / 1920 bands — a sensible spread.

### 4. Phone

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

Candidates compared:

| Preset | Screen | Viewport | dPR |
|---|---|---|---|
| `iPhone 14` | 390×844 | 390×664 | 3 |
| **`iPhone 15`** | **393×852** | **393×659** | **3** |
| `iPhone 16` | 393×852 | 393×659 | 3 |
| `iPhone 16e` | 390×844 | 390×651 | 3 |
| `iPhone 17` | 402×874 | 402×681 | 3 |

- `iPhone 15` and `iPhone 16` have **identical geometry** (393×659 @3); only the iOS version in the UA differs (17_5 vs 18_7). The choice is irrelevant to layout detection; take `iPhone 15`. Swap to `iPhone 16` for a newer UA without touching any threshold.
- `iPhone 14` (390) vs `iPhone 15` (393) is a 3px difference — no material distinction.
- `iPhone 17` (402) is slightly wider, but 393 is the most representative mainstream width today.

**Two traps worth remembering:**

1. `viewport.height (659) ≠ screen.height (852)`. The 193px difference is the browser address bar / toolbar the preset models. **Layout assertions must use `viewport`** — computing "above the fold" from `window.screen.height` would be off by nearly a full screen. `screen` only affects what the page reads from `window.screen`.
2. **iPhone landscape is not a dimension swap**: `iPhone 15 landscape` is `734×343`, not 852×393, because Safari's landscape UI takes different space and the preset models that faithfully. This project's four slots don't use iPhone landscape, but don't let the "just flip it" intuition mislead you.

---

## Suggested config shape

```ts
import { devices } from '@playwright/test';

export const VIEWPORTS = [
  {
    id: 'desktop',
    label: 'Desktop 1920×1080',
    use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } },
  },
  {
    id: 'tablet-portrait',
    label: 'iPad portrait 810×1080',
    use: { ...devices['iPad (gen 7)'] },
  },
  {
    id: 'tablet-landscape',
    label: 'iPad landscape 1080×810',
    use: { ...devices['iPad (gen 7) landscape'] },
  },
  {
    id: 'phone',
    label: 'iPhone portrait 393×659',
    use: { ...devices['iPhone 15'] },
  },
];
```

`defaultBrowserType` is embedded in each descriptor (chromium / webkit / webkit / webkit). Playwright Test projects pick the browser from it automatically; if you drive the raw `chromium.launch()` / `webkit.launch()` API yourself, read that field and dispatch on it.

Add a **fail-fast assertion** at startup: all four keys must exist in `devices`, otherwise throw and print the Playwright version. Preset names are plain strings — a typo yields `undefined`, spreads to nothing, and silently degrades to a default 1280×720 desktop context. The report would then be entirely wrong while raising no error, which is exactly the "silently produce a wrong report" failure the map forbids.

```ts
for (const v of VIEWPORTS) { /* look each key up in devices; throw if missing */ }
```

---

## Can WebKit run reliably on Windows 11?

**Yes, it is officially supported.** But several limitations bear directly on layout-audit accuracy.

### Official support status

- The system requirements page explicitly lists **Windows 11+ / Windows Server 2019+ / WSL**, and the Playwright home page states support for "Chromium, WebKit and Firefox on **Windows**, Linux and macOS". This machine is Windows 11 Pro 26200, within range.
- Playwright's WebKit is its own patched build from WebKit `main`, **not** branded Safari; the docs state "Playwright doesn't work with the branded version of Safari since it relies on patches".
- `npx playwright install webkit` is sufficient on Windows; no extra system dependencies (`install-deps` is Linux-only).

### Known limitations, ordered by impact on this project

1. **Font rendering differs from real Safari (largest impact).**
   The Windows WebKit build uses the Windows font stack rather than macOS/iOS CoreText. Known issues: icon fonts rendering incompletely or with wrong glyphs, and `font-kerning: auto` not taking effect (microsoft/playwright#2626).
   → A concrete false-positive source for rule **③ text clipping** and rule **⑦ font size < 12px on mobile**: computed text widths won't match real devices, skewing the "clipped" verdict.
   → Mitigation: widen tolerances for text rules under WebKit viewports; `document.fonts.ready` is mandatory (already in the map); the ignore list must be able to suppress false positives precisely by `{rule, urlPattern, selector}` (already planned for v1).

2. **Headed and headless rendering differ.**
   Chromium and WebKit do not screenshot identically between headed and headless (microsoft/playwright#12683; Firefox is consistent).
   → **Pin the mode in config.** Don't let `layout-audit login` (headed) and the test run (headless) drive the same assertions. Login only produces `storageState`; all assertions run headless.

3. **Non-Apple WebKit builds ship a smaller feature set.**
   WebRTC, OffscreenCanvas and others are disabled in non-Apple WebKit builds, and Playwright's own `bootstrap.diff` turns off more (microsoft/playwright#31017, with PR #31831 adding docs).
   → Largely harmless for pure layout checks, but if the target site has components relying on Canvas/WebRTC, those regions may fail to render and get misjudged by rule **⑧ collapsed whitespace**.

4. **Media codecs vary by operating system.**
   The docs state "available media codecs vary substantially between Linux, macOS and Windows" and recommend "for the closest-to-Safari experience you should run WebKit on mac, for example if you do video playback".
   → A site's `<video>` may not decode under Windows WebKit, collapsing the element to zero size and triggering false positives in rule **⑥ image distortion / load failure** or rule **⑧ collapsed whitespace**. Recommend adding `video` to the default ignore-list candidates in v1.

5. **`isMobile` browser support.**
   From the `browser.newContext()` docs: `isMobile` — "Whether the `meta viewport` tag is taken into account and touch events are enabled. … Defaults to `false` and **is not supported in Firefox**."
   → **Both Chromium and WebKit support it**, so `isMobile: true` is effective for this project's three WebKit viewports and `meta viewport` is parsed correctly. Just don't run the mobile viewports on Firefox.

### Positioning

WebKit on Windows is a good "Safari engine approximation" for **geometric** problems — breakpoint misalignment, horizontal overflow, undersized tap targets — and unreliable for asserting **pixel-level text appearance**. That lines up with this project's settled route of heuristic layout assertions over visual-regression diffing: no route change needed, just looser tolerances on the text rules.

---

## Answers to the ticket's five questions

1. **Desktop: preset or custom?** → `Desktop Chrome` as the base (for its real Windows Chrome UA and chromium engine) plus an explicit `viewport: {1920, 1080}` override. The preset's own viewport is only 1280×720; without the override you don't get 1920.
2. **Which iPad portrait preset?** → **`iPad (gen 7)`**, 810×1080 @2, webkit. Not gen 11 (656px falls into the phone band), not gen 6 / Mini (768 sits exactly on a breakpoint boundary).
3. **How to express iPad landscape?** → Use the existing **`iPad (gen 7) landscape`**, 1080×810. The registry's landscape naming convention is `"<name> landscape"`; no manual viewport flipping.
4. **Which phone preset?** → **`iPhone 15`**, viewport 393×659 (screen 393×852) @3, webkit. `iPhone 16` is geometrically identical with a newer UA and is a lossless substitute.
5. **Do these presets exist in the current version?** → Yes. The `v1.63.0` and `main` registries were compared key by key: 207 devices, identical key sets, all four present. The only change is the browser version inside the UA, so **reference presets by spread and never copy the UA string**.
