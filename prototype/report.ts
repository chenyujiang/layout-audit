// PROTOTYPE — builds one self-contained HTML file you open by double-clicking.
//
// Grouped by ROOT CAUSE, not by finding. Offline analysis showed 1041 tap-target
// findings collapse into 103 structural shapes and 474 collapsed-whitespace
// findings into 51, so asking a human to judge findings one by one would be
// asking the same question hundreds of times.
//
// Run: node .proto-dist/report.js   (after run.js)

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Finding } from './types.js';

const OUT = join(process.cwd(), 'report', 'prototype');

const RULE_LABELS: Record<string, string> = {
  'horizontal-overflow': '(1) Horizontal overflow',
  'viewport-clipping': '(2) Clipped at the viewport edge',
  'text-clipping': '(3) Text clipping',
  'tap-target-size': '(5) Tap target too small',
  'image-distortion': '(6) Image distortion / load failure',
  'font-too-small': '(7) Font too small on mobile',
  'collapsed-whitespace': '(8) Collapsed whitespace',
};

const RULE_ORDER = [
  'horizontal-overflow',
  'viewport-clipping',
  'text-clipping',
  'image-distortion',
  'font-too-small',
  'tap-target-size',
  'collapsed-whitespace',
];

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const shapeOf = (sel: string) => sel.replace(/:nth-of-type\(\d+\)/g, '');

type Cluster = {
  rule: string;
  shape: string;
  rep: Finding;
  count: number;
  devices: Set<string>;
  pages: Set<string>;
};

async function main() {
  const raw = JSON.parse(await readFile(join(OUT, 'findings.json'), 'utf8')) as {
    findings: Finding[];
    crops: Record<string, string>;
  };

  const clusters = new Map<string, Cluster>();
  for (const f of raw.findings) {
    const shape = shapeOf(f.selector);
    const key = `${f.rule}|${shape}`;
    let c = clusters.get(key);
    if (!c) {
      c = { rule: f.rule, shape, rep: f, count: 0, devices: new Set(), pages: new Set() };
      clusters.set(key, c);
    }
    c.count++;
    c.devices.add(f.device);
    c.pages.add(new URL(f.url).pathname);
    // prefer a representative that actually has a crop to show
    if (!raw.crops[c.rep.id] && raw.crops[f.id]) c.rep = f;
  }

  const shown = [...clusters.values()].filter((c) => raw.crops[c.rep.id]);
  const hidden = [...clusters.values()].filter((c) => !raw.crops[c.rep.id]);

  const cropData: Record<string, string> = {};
  for (const c of shown) {
    const buf = await readFile(join(OUT, 'crops', raw.crops[c.rep.id]!));
    cropData[c.rep.id] = 'data:image/png;base64,' + buf.toString('base64');
  }

  const byRule = new Map<string, Cluster[]>();
  for (const c of shown) {
    if (!byRule.has(c.rule)) byRule.set(c.rule, []);
    byRule.get(c.rule)!.push(c);
  }
  for (const list of byRule.values()) list.sort((a, b) => b.count - a.count);

  const totalFindings = raw.findings.length;
  const ruleTotals = new Map<string, number>();
  const ruleClusters = new Map<string, number>();
  for (const f of raw.findings) ruleTotals.set(f.rule, (ruleTotals.get(f.rule) ?? 0) + 1);
  for (const c of clusters.values()) ruleClusters.set(c.rule, (ruleClusters.get(c.rule) ?? 0) + 1);

  const sections = RULE_ORDER.filter((r) => byRule.has(r))
    .map((rule) => {
      const list = byRule.get(rule)!;
      const hiddenHere = hidden.filter((c) => c.rule === rule).length;
      const cards = list
        .map(
          (c) => `
      <article class="card" data-rule="${esc(rule)}" data-key="${esc(c.rule + '|' + c.shape)}" data-count="${c.count}">
        <div class="badge">${c.count === 1 ? 'once' : `${c.count} times`}</div>
        <img src="${cropData[c.rep.id]}" alt="annotated screenshot" loading="lazy">
        <div class="meta">
          <div class="msg">${esc(c.rep.message)}</div>
          <div class="where">
            ${[...c.devices].sort().map((d) => `<b>${esc(d)}</b>`).join(' ')}
            &middot; ${[...c.pages].sort().map((p) => esc(p === '/' ? '/ (home)' : p.slice(0, 28))).join(', ')}
          </div>
          <code>${esc(c.shape)}</code>
          <dl>${Object.entries(c.rep.details)
            .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`)
            .join('')}</dl>
          <div class="verdict">
            <button data-v="real">Real problem</button>
            <button data-v="false">False alarm</button>
            <button data-v="unsure">Not sure</button>
          </div>
        </div>
      </article>`,
        )
        .join('');

      return `
    <section data-rule="${esc(rule)}">
      <h2>${esc(RULE_LABELS[rule] ?? rule)}</h2>
      <p class="tally">
        <b>${ruleTotals.get(rule) ?? 0}</b> findings collapse into
        <b>${ruleClusters.get(rule) ?? 0}</b> distinct shapes.
        ${list.length} shown${hiddenHere ? `, ${hiddenHere} without a screenshot` : ''}.
        Judged <span data-judged>0</span> &middot; false alarms
        <span data-rate>&mdash;</span>
        <span data-weighted></span>
      </p>
      <div class="cards">${cards}</div>
    </section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>layout-audit rule prototype — root-cause calibration</title>
<style>
  :root { --accent: #e5352b; --ink: #17181c; --muted: #6b7280; --line: #e5e7eb; }
  * { box-sizing: border-box }
  body { margin: 0; font: 15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         color: var(--ink); background: #fafafa }
  header { padding: 40px 32px 28px; background: #fff; border-bottom: 1px solid var(--line) }
  header h1 { margin: 0 0 10px; font-size: 26px; letter-spacing: -.02em }
  header p { margin: 0 0 10px; max-width: 74ch; color: #374151 }
  header .note { color: var(--muted); font-size: 14px }
  main { padding: 32px }
  section { margin-bottom: 52px }
  section h2 { font-size: 19px; margin: 0 0 4px }
  .tally { margin: 0 0 18px; color: var(--muted); font-size: 14px }
  .tally b { color: var(--ink) }
  .cards { display: grid; gap: 18px; grid-template-columns: repeat(auto-fill, minmax(430px, 1fr)) }
  .card { position: relative; background: #fff; border: 1px solid var(--line); border-radius: 10px;
          overflow: hidden; display: flex; flex-direction: column }
  .card.done-real { border-color: var(--accent); box-shadow: inset 5px 0 0 var(--accent) }
  .card.done-false { opacity: .45 }
  .card.done-unsure { border-color: #f59e0b; box-shadow: inset 5px 0 0 #f59e0b }
  .badge { position: absolute; top: 10px; right: 10px; z-index: 2; background: rgba(23,24,28,.86);
           color: #fff; font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px }
  .card img { width: 100%; max-height: 320px; object-fit: contain; object-position: top left;
              background: #f3f4f6; border-bottom: 1px solid var(--line) }
  .meta { padding: 14px 16px 16px }
  .msg { font-weight: 600; margin-bottom: 6px }
  .where { color: var(--muted); font-size: 12.5px; margin-bottom: 8px }
  .where b { color: #374151; font-weight: 600 }
  code { display: block; font-size: 11.5px; color: #374151; background: #f3f4f6; padding: 6px 8px;
         border-radius: 5px; word-break: break-all; margin-bottom: 10px }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 0 0 12px; font-size: 12.5px }
  dt { color: var(--muted) }
  dd { margin: 0; font-variant-numeric: tabular-nums }
  .verdict { display: flex; gap: 8px }
  .verdict button { flex: 1; padding: 8px; border: 1px solid var(--line); background: #fff;
                    border-radius: 6px; cursor: pointer; font: inherit; font-size: 13px }
  .verdict button:hover { border-color: var(--ink) }
  .verdict button.on { background: var(--ink); color: #fff; border-color: var(--ink) }
  #summary { position: sticky; bottom: 0; background: #fff; border-top: 1px solid var(--line);
             padding: 14px 32px; font-size: 14px; display: flex; gap: 26px; flex-wrap: wrap;
             align-items: center }
  #summary b { font-variant-numeric: tabular-nums }
  #summary button { padding: 7px 14px; border: 1px solid var(--ink); background: var(--ink);
                    color: #fff; border-radius: 6px; cursor: pointer; font: inherit; font-size: 13px }
</style>

<header>
  <h1>Rule prototype &mdash; root-cause calibration</h1>
  <p>
    Each card is one <b>structural shape</b> the draft rules flagged, with the offending element
    boxed in red and a badge showing how many times that same shape fired across the run. The
    question: <b>is this shape genuinely broken layout, or is the rule firing on normal markup?</b>
  </p>
  <p class="note">
    ${totalFindings} raw findings across 24 captures (6 pages &times; 4 viewports, anonymous)
    collapse into ${clusters.size} shapes, ${shown.length} of which have a screenshot here.
    Judging one shape settles every finding behind it, so the per-rule figures below show both the
    plain false-alarm rate and the rate weighted by how many findings each shape represents.
  </p>
</header>

<main>${sections}</main>

<div id="summary"></div>

<script>
  const verdicts = {};

  document.querySelectorAll('.verdict button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.card');
      const v = btn.dataset.v;
      verdicts[card.dataset.key] = {
        rule: card.dataset.rule,
        verdict: v,
        weight: Number(card.dataset.count),
      };
      card.querySelectorAll('.verdict button').forEach((b) => b.classList.toggle('on', b === btn));
      card.className = 'card done-' + v;
      render();
    });
  });

  function rates(list) {
    const decided = list.filter((v) => v.verdict !== 'unsure');
    const falses = decided.filter((v) => v.verdict === 'false');
    const wTotal = decided.reduce((a, v) => a + v.weight, 0);
    const wFalse = falses.reduce((a, v) => a + v.weight, 0);
    return {
      judged: list.length,
      plain: decided.length ? Math.round((falses.length / decided.length) * 100) : null,
      weighted: wTotal ? Math.round((wFalse / wTotal) * 100) : null,
    };
  }

  function render() {
    document.querySelectorAll('section[data-rule]').forEach((sec) => {
      const mine = Object.values(verdicts).filter((v) => v.rule === sec.dataset.rule);
      const r = rates(mine);
      sec.querySelector('[data-judged]').textContent = r.judged;
      sec.querySelector('[data-rate]').textContent = r.plain === null ? '\\u2014' : r.plain + '% of shapes';
      sec.querySelector('[data-weighted]').textContent =
        r.weighted === null ? '' : '\\u00b7 ' + r.weighted + '% of findings';
    });

    const all = Object.values(verdicts);
    const r = rates(all);
    document.getElementById('summary').innerHTML =
      '<span>Judged <b>' + r.judged + '</b> of <b>' +
        document.querySelectorAll('.card').length + '</b> shapes</span>' +
      '<span>False alarms <b>' + (r.plain === null ? '\\u2014' : r.plain + '%') + '</b> of shapes</span>' +
      '<span>Weighted by findings <b>' +
        (r.weighted === null ? '\\u2014' : r.weighted + '%') + '</b></span>' +
      '<span style="margin-left:auto"><button id="copy">Copy results</button></span>';
    document.getElementById('copy').onclick = () =>
      navigator.clipboard.writeText(JSON.stringify(verdicts, null, 2));
  }

  render();
</script>
</html>`;

  const out = join(OUT, 'calibration.html');
  await writeFile(out, html, 'utf8');
  console.log(`${totalFindings} findings -> ${clusters.size} shapes; ${shown.length} cards, ${hidden.length} shapes without a crop`);
  console.log(out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
