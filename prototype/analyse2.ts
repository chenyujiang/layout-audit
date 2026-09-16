// PROTOTYPE — second offline pass. The first pass killed my guesses, so this
// one asks the question that actually matters: how much of the volume is ONE
// root cause counted many times?

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ancestorsOf, DEFAULT_THRESHOLDS, thresholdsFor } from './rules.js';
import type { ElementMeasurement, PageSnapshot } from './types.js';

const OUT = join(process.cwd(), 'report', 'prototype');
const TOUCH = new Set(['phone', 'tablet-portrait', 'tablet-landscape']);

const visible = (e: ElementMeasurement) =>
  e.display !== 'none' && e.visibility !== 'hidden' && e.opacity > 0.01 && e.rect.w > 0 && e.rect.h > 0;

const pct = (n: number, d: number) => (d === 0 ? '—' : `${((n / d) * 100).toFixed(1)}%`);

/** Strip :nth-of-type() indices: two siblings from the same template collapse. */
const shape = (sel: string) => sel.replace(/:nth-of-type\(\d+\)/g, '');

const snapshots: PageSnapshot[] = JSON.parse(await readFile(join(OUT, 'snapshots.json'), 'utf8'));

// ---- (5) how many distinct structural shapes? ---------------------------------

const tap: { s: PageSnapshot; e: ElementMeasurement }[] = [];
for (const s of snapshots) {
  if (!TOUCH.has(s.device)) continue;
  const t = thresholdsFor(s.engine, DEFAULT_THRESHOLDS);
  for (const e of s.elements) {
    if (visible(e) && e.interactive && (e.rect.w < t.minTapTargetPx || e.rect.h < t.minTapTargetPx)) {
      tap.push({ s, e });
    }
  }
}

const shapes5 = new Map<string, number>();
for (const h of tap) {
  const k = `${h.s.device}|${shape(h.e.sel)}`;
  shapes5.set(k, (shapes5.get(k) ?? 0) + 1);
}
console.log(`(5) Tap target: ${tap.length} findings across ${shapes5.size} distinct shapes`);
console.log(`    collapsing repeats of one shape leaves ${shapes5.size} (${pct(shapes5.size, tap.length)} of the volume)`);
console.log('    biggest clusters:');
[...shapes5.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  .forEach(([k, n]) => console.log(`      ${String(n).padStart(4)}x  ${k.slice(0, 110)}`));

// how short are the one-axis failures?
const heights = tap.filter((h) => h.e.rect.w >= 44 && h.e.rect.h < 44).map((h) => Math.round(h.e.rect.h));
heights.sort((a, b) => a - b);
console.log(`\n    wide-but-short (w>=44, h<44): ${heights.length}`);
console.log(`      height p10=${heights[Math.floor(heights.length * 0.1)]} median=${heights[Math.floor(heights.length / 2)]} p90=${heights[Math.floor(heights.length * 0.9)]}`);
for (const cut of [24, 30, 36, 40]) {
  console.log(`      if the minimum were ${cut}px: ${heights.filter((h) => h < cut).length} of ${heights.length} still flagged`);
}

// ---- (8) how many are nested inside another collapsed container? ---------------

const col: { s: PageSnapshot; e: ElementMeasurement }[] = [];
for (const s of snapshots) {
  for (const e of s.elements) {
    if (e.display === 'none' || e.visibility === 'hidden') continue;
    if (e.position !== 'static' && e.position !== 'relative') continue;
    if (e.rect.h === 0 && e.rect.w > 0 && e.childCount > 0 && e.descendantTextLen >= 1) col.push({ s, e });
  }
}

const hitIds = new Map<PageSnapshot, Set<number>>();
for (const h of col) {
  if (!hitIds.has(h.s)) hitIds.set(h.s, new Set());
  hitIds.get(h.s)!.add(h.e.i);
}
const outermost = col.filter((h) => !ancestorsOf(h.s, h.e).some((a) => hitIds.get(h.s)!.has(a.i)));
const anyZeroHeightAncestor = col.filter((h) => ancestorsOf(h.s, h.e).some((a) => a.rect.h === 0));

console.log(`\n(8) Collapsed whitespace: ${col.length} findings`);
console.log(`    outermost only:                        ${outermost.length}  (${pct(outermost.length, col.length)})`);
console.log(`    has a zero-height ancestor (cascade):  ${anyZeroHeightAncestor.length}  (${pct(anyZeroHeightAncestor.length, col.length)})`);

const shapes8 = new Map<string, number>();
for (const h of outermost) {
  const k = `${h.s.device}|${shape(h.e.sel)}`;
  shapes8.set(k, (shapes8.get(k) ?? 0) + 1);
}
console.log(`    outermost + shape-collapsed:           ${shapes8.size}`);
console.log('    biggest remaining clusters:');
[...shapes8.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  .forEach(([k, n]) => console.log(`      ${String(n).padStart(4)}x  ${k.slice(0, 110)}`));

// ---- what would the whole report look like after both changes? ----------------
const findings = JSON.parse(await readFile(join(OUT, 'findings.json'), 'utf8')) as { findings: { rule: string }[] };
const others = findings.findings.filter((f) => f.rule !== 'tap-target-size' && f.rule !== 'collapsed-whitespace').length;
console.log(`\nTotal today: ${findings.findings.length}`);
console.log(`After shape-collapsing (5) and outermost+shape on (8): ${shapes5.size + shapes8.size + others}`);
