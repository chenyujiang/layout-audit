// PROTOTYPE — the judging half. Every rule is a pure function of
// (snapshot, thresholds). No DOM, no Playwright, no I/O: that is what makes
// re-tuning thresholds against saved snapshots an offline, instant operation.

import type {
  ElementMeasurement,
  Finding,
  IgnoreEntry,
  PageSnapshot,
  RuleId,
  Severity,
  Thresholds,
} from './types.js';

export const DEFAULT_THRESHOLDS: Thresholds = {
  overflowTolerancePx: 1,
  clippingTolerancePx: 2,
  minClippedWidthPx: 8,
  textClippingTolerancePx: 1,
  minTapTargetPx: 44,
  imageAspectTolerance: 0.1,
  minFontSizePx: 12,
  collapsedMinDescendantTextLen: 1,
};

/** #4: WebKit on Windows diverges from real Safari on font rendering. */
export const WEBKIT_THRESHOLD_OVERRIDES: Partial<Thresholds> = {
  textClippingTolerancePx: 3,
  minFontSizePx: 11.5,
};

const TOUCH_DEVICES = new Set(['phone', 'tablet-portrait', 'tablet-landscape']);

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function visible(e: ElementMeasurement): boolean {
  return (
    e.display !== 'none' &&
    e.visibility !== 'hidden' &&
    e.opacity > 0.01 &&
    e.rect.w > 0 &&
    e.rect.h > 0
  );
}

function make(
  snap: PageSnapshot,
  e: ElementMeasurement,
  rule: RuleId,
  severity: Severity,
  message: string,
  details: Record<string, number | string>,
): Finding {
  return {
    id: hash([rule, snap.url, snap.device, snap.authMode, e.sel].join('|')),
    rule,
    severity,
    url: snap.url,
    device: snap.device,
    engine: snap.engine,
    authMode: snap.authMode,
    selector: e.sel,
    label: e.label,
    boundingBox: { x: e.rect.x, y: e.rect.y, width: e.rect.w, height: e.rect.h },
    details,
    message,
    degraded: snap.degraded,
  };
}

/** Walk up the parent chain. Used both by rules and by ignore matching. */
export function ancestorsOf(s: PageSnapshot, e: ElementMeasurement): ElementMeasurement[] {
  const out: ElementMeasurement[] = [];
  let p = e.parent;
  while (p >= 0) {
    const el = s.elements[p];
    if (!el) break;
    out.push(el);
    p = el.parent;
  }
  return out;
}

// (1) Horizontal overflow -----------------------------------------------------
// Reports the OUTERMOST offenders only. Reporting every descendant that sticks
// out turns one broken element into thirty findings.
function horizontalOverflow(s: PageSnapshot, t: Thresholds): Finding[] {
  const overflowBy = s.doc.scrollW - s.doc.clientW;
  if (overflowBy <= t.overflowTolerancePx) return [];

  const limit = s.doc.clientW + t.overflowTolerancePx;
  const offender = new Set<number>();
  for (const e of s.elements) {
    if (!visible(e)) continue;
    if (e.rect.x + e.rect.w > limit) offender.add(e.i);
  }

  const outermost = s.elements.filter((e) => {
    if (!offender.has(e.i)) return false;
    return !ancestorsOf(s, e).some((a) => offender.has(a.i));
  });

  return outermost.map((e) =>
    make(
      s,
      e,
      'horizontal-overflow',
      'error',
      `Page scrolls ${overflowBy}px wider than the viewport; this element reaches ${Math.round(e.rect.x + e.rect.w)}px.`,
      {
        docScrollWidth: s.doc.scrollW,
        viewportWidth: s.doc.clientW,
        overflowBy,
        elementRight: Math.round(e.rect.x + e.rect.w),
      },
    ),
  );
}

// (2) Clipped at the viewport edge --------------------------------------------
// An element that starts inside the viewport but is cut off by its right edge.
// Vertical is deliberately not checked: that is just the page scrolling.
function viewportClipping(s: PageSnapshot, t: Thresholds): Finding[] {
  const vw = s.viewport.w;
  return s.elements
    .filter((e) => visible(e))
    .filter((e) => e.rect.w >= t.minClippedWidthPx)
    .filter((e) => e.hasText || e.img !== null)
    .filter((e) => e.rect.x < vw - t.clippingTolerancePx && e.rect.x + e.rect.w > vw + t.clippingTolerancePx)
    .map((e) => {
      const hidden = Math.round(e.rect.x + e.rect.w - vw);
      return make(
        s,
        e,
        'viewport-clipping',
        'error',
        `Element is cut off by the right edge of the viewport: ${hidden}px of it is not visible.`,
        {
          viewportWidth: vw,
          elementLeft: Math.round(e.rect.x),
          elementRight: Math.round(e.rect.x + e.rect.w),
          hiddenPx: hidden,
        },
      );
    });
}

// (3) Text clipping -----------------------------------------------------------
function textClipping(s: PageSnapshot, t: Thresholds): Finding[] {
  return s.elements
    .filter((e) => visible(e) && e.hasText)
    .filter((e) => {
      const cutW = e.overflowX !== 'visible' && e.scrollW - e.clientW > t.textClippingTolerancePx;
      const cutH = e.overflowY !== 'visible' && e.scrollH - e.clientH > t.textClippingTolerancePx;
      return cutW || cutH;
    })
    .map((e) =>
      make(
        s,
        e,
        'text-clipping',
        'error',
        `Text is cut off: content is ${e.scrollW}x${e.scrollH}px inside a ${e.clientW}x${e.clientH}px box that hides its overflow.`,
        {
          scrollWidth: e.scrollW,
          clientWidth: e.clientW,
          scrollHeight: e.scrollH,
          clientHeight: e.clientH,
          overflowX: e.overflowX,
          overflowY: e.overflowY,
        },
      ),
    );
}

// (5) Tap target size ---------------------------------------------------------
function tapTargetSize(s: PageSnapshot, t: Thresholds): Finding[] {
  if (!TOUCH_DEVICES.has(s.device)) return [];
  return s.elements
    .filter((e) => visible(e) && e.interactive)
    .filter((e) => e.rect.w < t.minTapTargetPx || e.rect.h < t.minTapTargetPx)
    .map((e) =>
      make(
        s,
        e,
        'tap-target-size',
        e.inlineInText ? 'info' : 'warning',
        `Tap target is ${Math.round(e.rect.w)}x${Math.round(e.rect.h)}px, below the ${t.minTapTargetPx}px minimum.`,
        {
          width: Math.round(e.rect.w),
          height: Math.round(e.rect.h),
          minimum: t.minTapTargetPx,
          inlineInText: String(e.inlineInText),
        },
      ),
    );
}

// (6) Image distortion / load failure ------------------------------------------
function imageDistortion(s: PageSnapshot, t: Thresholds): Finding[] {
  const out: Finding[] = [];
  for (const e of s.elements) {
    if (!e.img) continue;
    if (e.img.broken) {
      out.push(
        make(s, e, 'image-distortion', 'error', 'Image failed to load.', {
          src: e.img.src,
          naturalWidth: 0,
        }),
      );
      continue;
    }
    if (!visible(e) || e.img.natW === 0 || e.img.natH === 0) continue;
    const natural = e.img.natW / e.img.natH;
    const rendered = e.rect.w / e.rect.h;
    const drift = Math.abs(rendered - natural) / natural;
    if (drift > t.imageAspectTolerance) {
      out.push(
        make(
          s,
          e,
          'image-distortion',
          'warning',
          `Image is stretched: rendered at ${rendered.toFixed(2)}:1 but its source is ${natural.toFixed(2)}:1, ${Math.round(drift * 100)}% off.`,
          {
            naturalWidth: e.img.natW,
            naturalHeight: e.img.natH,
            renderedWidth: Math.round(e.rect.w),
            renderedHeight: Math.round(e.rect.h),
            driftPct: Math.round(drift * 100),
            src: e.img.src,
          },
        ),
      );
    }
  }
  return out;
}

// (7) Font too small on mobile --------------------------------------------------
function fontTooSmall(s: PageSnapshot, t: Thresholds): Finding[] {
  if (s.device !== 'phone') return [];
  return s.elements
    .filter((e) => visible(e) && e.hasText && e.textLen > 2 && e.fontSize > 0 && e.fontSize < t.minFontSizePx)
    .map((e) =>
      make(
        s,
        e,
        'font-too-small',
        'warning',
        `Text renders at ${e.fontSize}px on a phone, below the ${t.minFontSizePx}px minimum.`,
        { fontSize: e.fontSize, minimum: t.minFontSizePx, textLength: e.textLen },
      ),
    );
}

// (8) Collapsed whitespace -------------------------------------------------------
// Highest false-positive risk of the seven, so it is the most conservative:
// the element must have zero height while genuinely containing text.
function collapsedWhitespace(s: PageSnapshot, t: Thresholds): Finding[] {
  return s.elements
    .filter((e) => e.display !== 'none' && e.visibility !== 'hidden')
    .filter((e) => e.position === 'static' || e.position === 'relative')
    .filter((e) => e.rect.h === 0 && e.rect.w > 0)
    .filter((e) => e.childCount > 0 && e.descendantTextLen >= t.collapsedMinDescendantTextLen)
    .map((e) =>
      make(
        s,
        e,
        'collapsed-whitespace',
        'warning',
        `Container has zero height but holds ${e.descendantTextLen} characters of content.`,
        {
          height: 0,
          width: Math.round(e.rect.w),
          childCount: e.childCount,
          descendantTextLen: e.descendantTextLen,
        },
      ),
    );
}

export const RULES: Record<RuleId, (s: PageSnapshot, t: Thresholds) => Finding[]> = {
  'horizontal-overflow': horizontalOverflow,
  'viewport-clipping': viewportClipping,
  'text-clipping': textClipping,
  'tap-target-size': tapTargetSize,
  'image-distortion': imageDistortion,
  'font-too-small': fontTooSmall,
  'collapsed-whitespace': collapsedWhitespace,
};

export function thresholdsFor(engine: string, base: Thresholds = DEFAULT_THRESHOLDS): Thresholds {
  return engine === 'webkit' ? { ...base, ...WEBKIT_THRESHOLD_OVERRIDES } : base;
}

export function runRules(s: PageSnapshot, base: Thresholds = DEFAULT_THRESHOLDS): Finding[] {
  const t = thresholdsFor(s.engine, base);
  return Object.values(RULES).flatMap((fn) => fn(s, t));
}

/**
 * All specified fields ANDed; an omitted field is a wildcard. The selector
 * matches the element itself OR any ancestor, so one entry can silence a whole
 * third-party widget rather than needing one entry per element inside it.
 */
export function isIgnored(f: Finding, ignores: IgnoreEntry[], selfAndAncestorSelectors: string[]): boolean {
  return ignores.some((ig) => {
    if (ig.rule && ig.rule !== f.rule) return false;
    if (ig.urlPattern && !new RegExp(ig.urlPattern).test(f.url)) return false;
    if (ig.selector && !selfAndAncestorSelectors.some((s) => s.includes(ig.selector!))) return false;
    return true;
  });
}
