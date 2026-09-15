---
kind: wayfinder:task
ticket: 2
title: Site recon — www.sopersmac.co.nz
observed: 2026-09-15, ~09:20–10:10 UTC
---

# Site recon — www.sopersmac.co.nz

## Target change

The ticket named `https://sopersmac.aoiws.co.nz/` (the client's test site). That host is **paused overnight** and returned HTTP 522 (Cloudflare edge up, origin unreachable) for every request during this session. The repo owner redirected recon to the production site **`https://www.sopersmac.co.nz/`**, which is what this document describes.

The two hosts are not the same stack: the test host sits behind **Cloudflare**; production resolves to **3.102.247.6 (AWS Sydney)** and returns no `server: cloudflare` header. Findings below therefore describe production only, and may not transfer to the test host.

## Measurement caveat — read this before trusting any timing

Local bandwidth during this session was **~29 KB/s**, measured against cdnjs and raw.githubusercontent as controls (87 KB of jQuery took 2.98 s; 73 KB of lodash took 3.86 s). Every duration recorded here is dominated by that constraint and is **not a property of the site**. Re-measure on a normal connection before drawing any performance conclusion.

This also aborted the Playwright browser download (~140 MB at that rate). Playwright was instead pointed at the locally installed Chrome via `chromium.launch({ channel: 'chrome' })`, which needs no download — a useful fallback worth remembering.

## 1. Does bot filtering block Playwright?

**No. A real browser engine gets through; `curl` does not.**

| Client | `/` | `/robots.txt` | `/sitemap.xml` | Static CSS |
|---|---|---|---|---|
| `curl` (plain, and with a real Chrome UA + full browser header set) | **403** | **403** | **403** | **403** |
| Playwright → system Chrome, headless | **200** | **200** | 404 | — |
| Real Chrome (browser automation) | **200** | — | — | — |

The filter is not UA-based: a complete set of browser-like headers (`Sec-Fetch-*`, `Accept-Language`, `Accept-Encoding`, `Upgrade-Insecure-Requests`) still got 403. It keys on something `curl` cannot fake — most likely the TLS/HTTP2 fingerprint. Playwright satisfies it because it *is* Chrome.

Notably, Playwright's `ctx.request.get()` (an API request, not a page navigation) also returned 200, so the whole browser context is trusted once established.

**Unverified**: the headed run could not be evaluated — the launched browser closed after 5.4 s, most likely a profile conflict with the repo owner's already-running Chrome. Headless was sufficient to answer the question, so this was not pursued.

**No CAPTCHA** was detected on the login page.

## 2. SPA or server-rendered?

**Server-rendered multi-page ASP.NET WebForms, on DNN (DotNetNuke).** Not an SPA.

Evidence:
- `__VIEWSTATE`, `__EVENTTARGET`, `__EVENTARGUMENT`, `__LASTFOCUS` hidden inputs inside a single page-level `<form method="post" action="/" id="Form">`
- `/DesktopModules/...` module paths, `/Portals/_default/Skins/20072-UnlimitedColorsPack-054/`, `/Resources/Shared/stylesheets/dnndefault/7.0.0/default.css`
- jQuery 3.5.1 + jQuery Migrate + jQuery UI; no React/Vue/Angular/Next/Nuxt/Shopify/WordPress fingerprints

**Consequence for the crawler**: navigation is ordinary `<a href>` links — 230 anchors on the home page, 211 of them same-origin. A link-following crawler works; no JS-route interception needed.

Third-party tags present: Google Tag Manager (`GTM-MHT4H8D`), Google Analytics, Facebook Pixel, Hotjar (`hotjar-1017499`).

## 3. Is `sitemap.xml` available?

**No — 404** (`text/html`, 1245 bytes, i.e. the site's own 404 page).

`robots.txt` **is** served (200). It is an allowlist-shaped config: `Googlebot`, `Googlebot-Image`, `Googlebot-News`, `AdsBot-Google` explicitly allowed; `Meta-ExternalAgent` / `meta-externalagent` disallowed. **Only the first 300 characters were captured** — the `User-agent: *` rule and any `Sitemap:` directive were not read and should be checked before the crawler ships.

**Consequence**: the crawl must discover URLs by following links. There is no sitemap shortcut.

## 4. Route templates

**103 unique same-origin paths from the home page alone.**

First-segment distribution:

| First segment | Count |
|---|---|
| `/Ordering` | **74** |
| `/Services` | 6 |
| `/My-Account` | 3 |
| singletons | 20 |

The singletons: `/`, `/Contact-Us`, `/Brands`, `/Careers`, `/Company`, `/Inspiration-Blog`, `/checkout/`, `/register`, `/Sopersmac-Login`, `/Door_Hardware`, `/Door-Hardware`, `/Window-Hardware`, `/Windows`, `/Cabinet_Hardware`, `/Bathroom_Hardware`, `/General_Hardware`, `/Sliding-Door`.

**`/Ordering/Filtering/` is a deeply nested faceted category tree**, alternating a category code with its display name:

```
/Ordering/Filtering/C_01/Door+Hardware/C_01003/Door+Handles/C_01003004/Door+Knobs+on+Plate
/Ordering/Filtering/C_01/Door+Hardware/C_01001/Bolts/C_01001002/Flush+Bolts
/Ordering/Filtering/C_01/Door+Hardware/C_01002/Door+Controls/C_01002007/Floor+Springs+and+Pivot+Sets
```

Template: `/Ordering/Filtering/(C_\d+/<name>)+`, nesting at least three levels deep. Display names are `+`-encoded. One URL was seen with a mismatched prefix (`/Ordering/Filtering/C_04/Door%20Hardware/C_01/Door+Hardware/...`), so the code/name pairs are not perfectly consistent.

**This is the single most important crawl finding.** 74 of 103 home-page links are one template rendering near-identical layouts. Without route-template dedup the 15-page budget would be spent entirely on interchangeable category pages, and the crawl would never reach `/Contact-Us`, `/Brands`, the blog, or the account area. It also confirms the combinatorial-explosion risk that motivated the dedup requirement.

## 5. Login entry point and `loggedInIndicator`

- **Login URL**: `/Sopersmac-Login?returnurl=<url-encoded path>` — returns 200, title `Sopersmac | Login`
- **Register**: `/register`, plus a "REGISTER TRADE ACCOUNT" route at `/Services/Trade-Support`
- **Authenticated-only areas**: `/My-Account/My-Dashboard`, `/My-Account/Current-Favourites`, `/My-Account/View-Saved-Wishlist`
- An `AO_Impersonator` module (`/DesktopModules/AO_Impersonator/js/Impersonator.js`) loads on **every page**, indicating B2B trade accounts with staff impersonation. Worth knowing before choosing a test account.
- **No CAPTCHA** on the login page.

**Recommended `loggedInIndicator`**: navigate to `/My-Account/My-Dashboard` and assert the final URL is not `/Sopersmac-Login`. A redirect-based check is more robust here than a selector, because this page's DOM is slow to populate (see below) and a selector check would race it.

**Unverified**: the login form's field selectors could not be enumerated — the page body had not rendered within the settle window at this bandwidth.

## 6. Carousels, lazy loading, skeletons

- **Carousel: yes.** DNNGo_LayerGallery with the `Effect_01_SliderRevolution3D` theme stylesheet, plus `thumbnail-slider.js`. A `[class*="slider"]` element was present in the DOM. Auto-advancing sliders move between screenshots and must be frozen.
- **Attribute-based lazy loading: none.** 0 of 55 home-page images use `loading="lazy"`, `data-src`, `data-lazy` or `data-original` — all are eager `src`. The map's "scroll to the bottom to trigger lazy loading" step buys nothing measurable on this site, though it remains harmless and useful for other targets.
- **Cookie consent**: DNN's `cookieconsent.min.css` and `js/dnn.cookieconsent.js` are loaded, but no banner element was in the DOM at observation time. It may be suppressed by a stored consent cookie or injected later. Assume a banner can appear and handle it.
- `meta viewport` is present with `width=device-width` — the site is intended to be responsive, so mobile viewports will exercise real breakpoints.
- The home page showed **no horizontal overflow** at 1920×1080 (`scrollWidth === clientWidth === 1920`).

## 7. Finding not on the ticket: page-readiness events do not fire

**`DOMContentLoaded` and `load` did not fire within the observation window, in two independent engines, while the DOM was fully populated.**

| Engine | Elapsed | `readyState` | `domContentLoadedEventEnd` | DOM content |
|---|---|---|---|---|
| Real Chrome | 166 s | `loading` | 0 (never fired) | 230 anchors, 55 images, 2916 chars |
| Playwright → Chrome, headless | 90 s (timeout) | `loading` | — | 230 anchors, 2916 chars |

Playwright's `page.goto(url, { waitUntil: 'domcontentloaded' })` **timed out at 90 s** on a page whose content was already complete and identical to what real Chrome rendered.

**Honest reading of this**: at ~29 KB/s, a synchronously-loaded script still in flight will hold back `DOMContentLoaded` while already-parsed DOM is visible. So this observation is *consistent with* the bandwidth constraint alone, and it is **not established** that these events fail to fire on a fast connection. That needs re-testing.

**But the engineering conclusion holds either way**: the tool cannot depend on `load` or `networkidle` as its readiness signal, because it has now been observed — under conditions a real user could plausibly hit — that neither arrives within 90 s on a page that is visually complete. `networkidle` is strictly weaker than `load`; if `load` is unreliable, `networkidle` is too.

**This contradicts a locked premise on the map**, which specifies `networkidle` as the first of the four stabilisation steps. That premise needs replacing with a content-based readiness check plus a bounded timeout. `waitUntil: 'commit'` followed by explicit polling worked in this session where `domcontentloaded` did not.

## Facts later tickets depend on

- Crawl entry point: `https://www.sopersmac.co.nz/`
- No sitemap; link-following crawl required
- Route-template dedup is mandatory, and the dominant template is `/Ordering/Filtering/(C_\d+/<name>)+`
- Login: `/Sopersmac-Login?returnurl=<encoded>`; auth check via `/My-Account/My-Dashboard` not redirecting
- Exclusion list must include `/checkout/`, `/register`, and any logout link (not yet located — it is only rendered when authenticated)
- Playwright can run against system Chrome with `channel: 'chrome'`, avoiding the browser download
- No CAPTCHA on login, so the manual-login flow is not strictly forced by anti-bot measures — but it remains the chosen approach
