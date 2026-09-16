// PROTOTYPE — builds one self-contained HTML file you open by double-clicking.
// Its whole job is to let a human mark each candidate finding as REAL or FALSE
// ALARM, so the default thresholds come from a measured false-positive rate
// rather than from my guesswork.
//
// Run: npx tsx prototype/report.ts   (after prototype/run.ts)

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

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function main() {
  const raw = JSON.parse(await readFile(join(OUT, 'findings.json'), 'utf8')) as {
    findings: Finding[];
    crops: Record<string, string>;
  };

  // Only findings with a crop can be judged by eye, so those are the sample.
  const judged = raw.findings.filter((f) => raw.crops[f.id]);
  const seen = new Set<string>();
  const sample = judged.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));

  const byRule = new Map<string, Finding[]>();
  for (const f of sample) {
    if (!byRule.has(f.rule)) byRule.set(f.rule, []);
    byRule.get(f.rule)!.push(f);
  }

  const totals = new Map<string, number>();
  for (const f of raw.findings) totals.set(f.rule, (totals.get(f.rule) ?? 0) + 1);

  const cropData: Record<string, string> = {};
  for (const f of sample) {
    const file = raw.crops[f.id]!;
    const buf = await readFile(join(OUT, 'crops', file));
    cropData[f.id] = 'data:image/png;base64,' + buf.toString('base64');
  }

  const sections = [...byRule.entries()]
    .map(([rule, fs]) => {
      const cards = fs
        .map(
          (f) => `
      <article class="card" data-rule="${esc(f.rule)}" data-id="${esc(f.id)}">
        <img src="${cropData[f.id]}" alt="annotated screenshot">
        <div class="meta">
          <div class="msg">${esc(f.message)}</div>
          <div class="where"><b>${esc(f.device)}</b> &middot; ${esc(new URL(f.url).pathname)}</div>
          <code>${esc(f.label)}</code>
          <dl>${Object.entries(f.details)
            .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`)
            .join('')}</dl>
          <div class="verdict">
            <button class="real" data-v="real">Real problem</button>
            <button class="false" data-v="false">False alarm</button>
            <button class="unsure" data-v="unsure">Not sure</button>
          </div>
        </div>
      </article>`,
        )
        .join('');

      return `
    <section data-rule="${esc(rule)}">
      <h2>${esc(RULE_LABELS[rule] ?? rule)}</h2>
      <p class="tally">
        <b data-count>${fs.length}</b> shown of <b>${totals.get(rule) ?? 0}</b> found across all pages.
        Judged <span data-judged>0</span>, false-alarm rate <span data-rate>&mdash;</span>
      </p>
      <div class="cards">${cards}</div>
    </section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>layout-audit rule prototype — threshold calibration</title>
<style>
  :root { --accent: #e5352b; --ink: #17181c; --muted: #6b7280; --line: #e5e7eb; }
  * { box-sizing: border-box }
  body { margin: 0; font: 15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         color: var(--ink); background: #fafafa }
  header { padding: 40px 32px 28px; background: #fff; border-bottom: 1px solid var(--line) }
  header h1 { margin: 0 0 8px; font-size: 26px; letter-spacing: -.02em }
  header p { margin: 0; max-width: 70ch; color: var(--muted) }
  main { padding: 32px }
  section { margin-bottom: 48px }
  section h2 { font-size: 19px; margin: 0 0 4px }
  .tally { margin: 0 0 18px; color: var(--muted); font-size: 14px }
  .cards { display: grid; gap: 18px; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)) }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 10px; overflow: hidden;
          display: flex; flex-direction: column }
  .card.done-real { border-color: var(--accent); box-shadow: inset 4px 0 0 var(--accent) }
  .card.done-false { opacity: .5 }
  .card.done-unsure { border-color: #f59e0b; box-shadow: inset 4px 0 0 #f59e0b }
  .card img { width: 100%; max-height: 340px; object-fit: contain; object-position: top left;
              background: #f3f4f6; border-bottom: 1px solid var(--line) }
  .meta { padding: 14px 16px 16px }
  .msg { font-weight: 600; margin-bottom: 6px }
  .where { color: var(--muted); font-size: 13px; margin-bottom: 8px }
  code { display: block; font-size: 12px; color: #374151; background: #f3f4f6; padding: 6px 8px;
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
             padding: 14px 32px; font-size: 14px; display: flex; gap: 24px; flex-wrap: wrap }
  #summary b { font-variant-numeric: tabular-nums }
</style>

<header>
  <h1>Rule prototype &mdash; threshold calibration</h1>
  <p>
    Every card below is one thing the draft rules flagged on the real test site, with the offending
    element boxed in red. The question this answers: <b>which of these are genuinely broken layout,
    and which are the rule firing on perfectly normal markup?</b> Mark each one, and the false-alarm
    rate per rule appears above its section. Those rates set the shipping thresholds &mdash; nothing
    here is a decision yet.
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
      verdicts[card.dataset.id] = { rule: card.dataset.rule, verdict: v };
      card.querySelectorAll('.verdict button').forEach((b) => b.classList.toggle('on', b === btn));
      card.className = 'card done-' + v;
      render();
    });
  });

  function render() {
    document.querySelectorAll('section[data-rule]').forEach((sec) => {
      const rule = sec.dataset.rule;
      const mine = Object.values(verdicts).filter((v) => v.rule === rule);
      const decided = mine.filter((v) => v.verdict !== 'unsure');
      const falses = decided.filter((v) => v.verdict === 'false').length;
      sec.querySelector('[data-judged]').textContent = mine.length;
      sec.querySelector('[data-rate]').textContent =
        decided.length ? Math.round((falses / decided.length) * 100) + '%' : '\\u2014';
    });

    const all = Object.values(verdicts);
    const decided = all.filter((v) => v.verdict !== 'unsure');
    const falses = decided.filter((v) => v.verdict === 'false').length;
    document.getElementById('summary').innerHTML =
      '<span>Judged <b>' + all.length + '</b> of <b>' +
        document.querySelectorAll('.card').length + '</b></span>' +
      '<span>False alarms <b>' + falses + '</b></span>' +
      '<span>Overall false-alarm rate <b>' +
        (decided.length ? Math.round((falses / decided.length) * 100) + '%' : '\\u2014') + '</b></span>' +
      '<span style="margin-left:auto"><button onclick="copyResults()">Copy results</button></span>';
  }

  function copyResults() {
    navigator.clipboard.writeText(JSON.stringify(verdicts, null, 2));
  }

  render();
</script>
</html>`;

  const out = join(OUT, 'calibration.html');
  await writeFile(out, html, 'utf8');
  console.log(`${sample.length} cards across ${byRule.size} rules`);
  console.log(out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
