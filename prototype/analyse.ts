// PROTOTYPE — offline replay over saved snapshots. No browser, no network.
// Asks: what structural shape are the (5) and (8) findings actually hitting,
// and how much would each candidate convergence condition remove?
//
// Run: node .proto-dist/analyse.js

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ancestorsOf, DEFAULT_THRESHOLDS, thresholdsFor } from './rules.js';
import type { ElementMeasurement, PageSnapshot } from './types.js';

const OUT = join(process.cwd(), 'report', 'prototype');
const TOUCH = new Set(['phone', 'tablet-portrait', 'tablet-landscape']);

function visible(e: ElementMeasurement): boolean {
  return e.display !== 'none' && e.visibility !== 'hidden' && e.opacity > 0.01 && e.rect.w > 0 && e.rect.h > 0;
}

function pct(n: number, d: number): string {
  return d === 0 ? '—' : `${((n / d) * 100).toFixed(1)}%`;
}

function table(title: string, rows: [string, number, number][]) {
  console.log(`\n${title}`);
  const w = Math.max(...rows.map((r) => r[0].length));
  for (const [label, n, total] of rows) {
    console.log(`  ${label.padEnd(w)}  ${String(n).padStart(5)}  ${pct(n, total).padStart(7)}`);
  }
}

const snapshots: PageSnapshot[] = JSON.parse(await readFile(join(OUT, 'snapshots.json'), 'utf8'));

// --- (5) tap targets -----------------------------------------------------------

type TapHit = { s: PageSnapshot; e: ElementMeasurement };
const tapHits: TapHit[] = [];
for (const s of snapshots) {
  if (!TOUCH.has(s.device)) continue;
  const t = thresholdsFor(s.engine, DEFAULT_THRESHOLDS);
  for (const e of s.elements) {
    if (!visible(e) || !e.interactive) continue;
    if (e.rect.w < t.minTapTargetPx || e.rect.h < t.minTapTargetPx) tapHits.push({ s, e });
  }
}

const N5 = tapHits.length;
const inlineInText = tapHits.filter((h) => h.e.inlineInText).length;
const hasBigClickableAncestor = tapHits.filter((h) =>
  ancestorsOf(h.s, h.e).some((a) => a.interactive && a.rect.w >= 44 && a.rect.h >= 44),
).length;
const offScreenTop = tapHits.filter((h) => h.e.rect.y + h.e.rect.h < 0 || h.e.rect.x + h.e.rect.w < 0).length;
const belowFold = tapHits.filter((h) => h.e.rect.y > h.s.doc.scrollH).length;
const zeroTextNoImg = tapHits.filter((h) => h.e.descendantTextLen === 0 && !h.e.img).length;
const tinyArea = tapHits.filter((h) => h.e.rect.w * h.e.rect.h < 100).length;
const onlyOneAxis = tapHits.filter(
  (h) => (h.e.rect.w >= 44) !== (h.e.rect.h >= 44),
).length;

table(`(5) Tap target — ${N5} raw hits on touch viewports`, [
  ['inline link inside prose', inlineInText, N5],
  ['inside a >=44px clickable ancestor', hasBigClickableAncestor, N5],
  ['scrolled off the top/left (negative coords)', offScreenTop, N5],
  ['below document height', belowFold, N5],
  ['no text and no image inside', zeroTextNoImg, N5],
  ['area < 100px^2', tinyArea, N5],
  ['fails on one axis only', onlyOneAxis, N5],
]);

const union5 = tapHits.filter(
  (h) =>
    h.e.inlineInText ||
    ancestorsOf(h.s, h.e).some((a) => a.interactive && a.rect.w >= 44 && a.rect.h >= 44),
).length;
console.log(`\n  Union of the first two conditions: ${union5} of ${N5} (${pct(union5, N5)}) would be suppressed`);
console.log(`  Remaining: ${N5 - union5}`);

const byTag5 = new Map<string, number>();
for (const h of tapHits) byTag5.set(h.e.tag, (byTag5.get(h.e.tag) ?? 0) + 1);
console.log('\n  By tag: ' + [...byTag5.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  .map(([t, n]) => `${t}=${n}`).join('  '));

// --- (8) collapsed whitespace ---------------------------------------------------

type ColHit = { s: PageSnapshot; e: ElementMeasurement };
const colHits: ColHit[] = [];
for (const s of snapshots) {
  for (const e of s.elements) {
    if (e.display === 'none' || e.visibility === 'hidden') continue;
    if (e.position !== 'static' && e.position !== 'relative') continue;
    if (!(e.rect.h === 0 && e.rect.w > 0)) continue;
    if (!(e.childCount > 0 && e.descendantTextLen >= 1)) continue;
    colHits.push({ s, e });
  }
}

const N8 = colHits.length;
const childIndexBySnapshot = new Map<PageSnapshot, Map<number, ElementMeasurement[]>>();
for (const s of snapshots) {
  const m = new Map<number, ElementMeasurement[]>();
  for (const e of s.elements) {
    if (e.parent < 0) continue;
    if (!m.has(e.parent)) m.set(e.parent, []);
    m.get(e.parent)!.push(e);
  }
  childIndexBySnapshot.set(s, m);
}

function descendantsVisible(s: PageSnapshot, e: ElementMeasurement): boolean {
  const kids = childIndexBySnapshot.get(s)!.get(e.i) ?? [];
  return kids.some((k) => visible(k) || descendantsVisible(s, k));
}

const contentStillVisible = colHits.filter((h) => descendantsVisible(h.s, h.e)).length;
const trulyInvisible = N8 - contentStillVisible;
const floatContainer = colHits.filter((h) => {
  const kids = childIndexBySnapshot.get(h.s)!.get(h.e.i) ?? [];
  return kids.length > 0 && kids.every((k) => k.position === 'absolute' || k.position === 'fixed' || k.rect.h > 0);
}).length;

table(`(8) Collapsed whitespace — ${N8} raw hits`, [
  ['content inside is still visible (clearfix/float)', contentStillVisible, N8],
  ['nothing inside renders at all', trulyInvisible, N8],
  ['all children positioned or non-zero height', floatContainer, N8],
]);

const byTag8 = new Map<string, number>();
for (const h of colHits) byTag8.set(h.e.tag, (byTag8.get(h.e.tag) ?? 0) + 1);
console.log('\n  By tag: ' + [...byTag8.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  .map(([t, n]) => `${t}=${n}`).join('  '));

console.log(`\n  If (8) required that nothing inside renders: ${trulyInvisible} findings remain (was ${N8})`);
