# Page readiness is decided by DOM quiescence, not by a load event

Site recon on `www.sopersmac.co.nz` found that neither `DOMContentLoaded` nor `load` fired within 90–166 s in two independent engines, while the DOM was already fully populated (230 anchors, 55 images); `page.goto(url, { waitUntil: 'domcontentloaded' })` timed out at 90 s on a visually complete page. Because `networkidle` is strictly weaker than `load`, no lifecycle event can be trusted as the readiness signal. We therefore navigate with `waitUntil: 'commit'` and decide readiness by **quiescence**: polling a geometric fingerprint of the page every 250 ms and declaring the page ready once two consecutive samples match.

## Considered options

- **`waitUntil: 'networkidle'`** — the original premise. Disproved by recon; also deprecated in Playwright's own guidance.
- **`waitUntil: 'load'` with a short timeout and fall-through** — still centred on an event observed not to arrive, and the fall-through path would be the common case rather than the exception, so the timeout would be doing all the work.
- **Quiescence polling** (chosen) — settles in ~500 ms on a fast page, waits as long as needed on a slow one, and depends on nothing that can fail to arrive.

## Consequences

- The fingerprint deliberately **excludes inline styles**. The target site runs an auto-advancing Slider Revolution carousel that rewrites inline styles on a timer; including them would mean the page never quiesces and every run would hang on the carousel.
- Quiescence can time out (default 30 s). That produces a third page state, `degraded`, rather than a binary capture/skip — see `CONTEXT.md`.
- The algorithm is fixed, not pluggable. Only `readiness.timeoutMs` and an optional `readiness.waitForSelector` are configurable; a pluggable predicate would amount to a script-execution surface in the config file.
