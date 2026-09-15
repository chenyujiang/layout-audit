# Page readiness is `load` as a precondition, then DOM quiescence as the signal

Site recon on `www.sopersmac.co.nz` found that neither `DOMContentLoaded` nor `load` fired within 90–166 s in two independent engines, while the DOM was already fully populated; `page.goto(url, { waitUntil: 'domcontentloaded' })` timed out at 90 s on a visually complete page. That ruled out waiting on a lifecycle event *alone*. We navigate with `waitUntil: 'commit'` and then decide readiness in two stages: a **gate** on `document.readyState === 'complete'`, followed by **quiescence** — polling a geometric fingerprint every 250 ms until two consecutive samples match. A page that fails to clear both stages inside the budget is `degraded`, not skipped.

## Why the gate exists

The first version of this decision used quiescence alone. Measurement disproved it. While a synchronous `<head>` script is in flight the DOM genuinely does not change between samples, so an *unrendered* page looks perfectly quiescent:

| Engine | quiescence-only verdict | actual final page |
|---|---|---|
| chromium 1920×1080 | ready at 4.0 s — `body` null, 37 elements, 0 images | 1762 elements, 2924 px, 15 images |
| webkit iPhone 15 | ready at 1.6 s — `body` null, 37 elements, 0 images | 1852 elements, 5191 px, 15 images |

Quiescence measures *stillness*, and a page that has not started is perfectly still. It needs a floor, and `readyState === 'complete'` is the cheapest correct one. With the gate in place both engines settle correctly:

| Engine | gate cleared | quiesced | stable over next 10 s |
|---|---|---|---|
| chromium | ~4.5 s | ~5.0 s | yes |
| webkit | 2.9 s | 3.4 s | yes |

The recon observation still stands, and is exactly what the budget and the `degraded` state are for: when `load` does not arrive, the gate does not clear, and the page is captured and flagged rather than either trusted or dropped.

## Why quiescence is still needed after the gate

`load` fires when subresources have finished, not when scripts have finished mutating the DOM. Post-load work — sliders initialising, deferred content injecting — moves layout after `complete`. Catching that is what `networkidle` was reaching for; quiescence does it by observing the DOM directly rather than inferring from network traffic.

## Considered options

- **`waitUntil: 'networkidle'`** — the original premise. Disproved by recon, and deprecated in Playwright's own guidance.
- **Quiescence alone** — the first version of this ADR. Disproved by the measurement above: it fires on an empty page.
- **`load` alone** — misses post-load DOM mutation, which is the common case on this target.
- **Gate then quiesce** (chosen).

## Consequences

- The fingerprint (`document.body.scrollHeight`, element count, image count, `readyState`) deliberately **excludes inline styles**. The target runs an auto-advancing Slider Revolution carousel that rewrites inline styles on a timer; including them would mean the page never quiesces. Measured: the fingerprint held steady across 10 s of carousel motion in both engines.
- Readiness can time out (default 30 s), producing a third page state, `degraded` — see `CONTEXT.md`.
- The algorithm is fixed, not pluggable. Only `readiness.timeoutMs` and an optional `readiness.waitForSelector` are configurable; a pluggable predicate would amount to a script-execution surface in the config file.
