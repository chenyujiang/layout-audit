# layout-audit

A general-purpose CLI that crawls a site and runs heuristic layout checks across several viewports, for both anonymous and authenticated sessions, producing an HTML report in which every finding is backed by an annotated screenshot.

## Language

### Page capture

**Readiness**:
The judgement that a page has finished rendering and its geometry can be trusted. Decided by [Quiescence](#quiescence), never by a lifecycle event.
_Avoid_: loaded, settled, ready state

**Quiescence**:
Two consecutive samples of a page's geometric fingerprint (`scrollHeight`, element count, image count, `readyState`) taken 250 ms apart being identical. Only meaningful once the [Readiness gate](#readiness-gate) has cleared: a page that has not started rendering is also perfectly still. The fingerprint excludes inline styles, so a running carousel does not prevent quiescence.

**Readiness gate**:
The precondition `document.readyState === 'complete'`, which must clear before quiescence is allowed to declare a page ready. Guards against quiescence firing on an empty page that is merely blocked on a synchronous script.
_Avoid_: idle, network idle, stability

**Stabilisation**:
The ordered sequence run between navigation and capture: quiescence poll → scroll to bottom and back → `document.fonts.ready` → freeze.
_Avoid_: preparation, setup, warm-up

**Freeze**:
The last stabilisation step, run immediately before capture: it stops CSS and WAAPI animations, sweeps all timer ids, and stubs out `requestAnimationFrame`, leaving the page motionless. Deliberately not run at load time, because many carousels compute their container height in a timer.
_Avoid_: pause, disable animations

**Degraded**:
The state of a page that was captured after its readiness timeout expired. Its findings are reported separately as low-confidence rather than being dropped or reported normally.
_Avoid_: failed, partial, timed out

### Results

**Finding**:
A single rule violation on a single page at a single viewport, carrying the evidence screenshot that shows it.
_Avoid_: issue, error, violation, defect

**Rule**:
One heuristic layout check (horizontal overflow, tap target size, and so on) that inspects a page's geometry and emits findings.
_Avoid_: check, assertion, test

**Route template**:
The pattern a set of near-identical URLs share, used to sample the crawl. On the first target, 74 of 103 home-page links collapse into the single template `/Ordering/Filtering/(C_\d+/<name>)+`.
_Avoid_: route pattern, URL pattern, page type
