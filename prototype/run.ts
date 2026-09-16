// PROTOTYPE — throwaway driver. Crawls a fixed set of real pages across the
// four locked viewports, measures each one, runs the candidate rules, and
// captures an annotated crop per sampled finding. Produces the data that
// prototype/report.ts turns into a single clickable HTML file.
//
// Run: npx tsx prototype/run.ts

import { chromium, webkit, devices, type Browser, type BrowserContext, type Page } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { measureInPage } from './measure.js';
import { runRules } from './rules.js';
import type { DeviceId, Engine, Finding, PageSnapshot } from './types.js';

const BASE = 'https://sopersmac.aoiws.co.nz';

const PAGES: { name: string; path: string }[] = [
  { name: 'Home', path: '/' },
  { name: 'Category grid', path: '/Ordering/Filtering/C_01/Door%2bHardware/C_01003/Door%2bHandles' },
  { name: 'Contact Us', path: '/Contact-Us' },
  { name: 'Brands', path: '/Brands' },
  { name: 'Inspiration Blog', path: '/Inspiration-Blog' },
  { name: 'Login', path: '/Sopersmac-Login?returnurl=%2f' },
];

const VIEWPORTS: { id: DeviceId; engine: Engine; use: Record<string, unknown> }[] = [
  { id: 'desktop', engine: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
  { id: 'tablet-portrait', engine: 'webkit', use: { ...devices['iPad (gen 7)'] } },
  { id: 'tablet-landscape', engine: 'webkit', use: { ...devices['iPad (gen 7) landscape'] } },
  { id: 'phone', engine: 'webkit', use: { ...devices['iPhone 15'] } },
];

const READINESS_BUDGET_MS = 30_000;
const CROPS_PER_RULE_PER_DEVICE = 60;

/** Strip :nth-of-type() indices so siblings from one template share a shape. */
const shapeOf = (sel: string) => sel.replace(/:nth-of-type\(\d+\)/g, '');

const OUT = join(process.cwd(), 'report', 'prototype');

// --- the readiness pipeline from ADR 0001 ------------------------------------

async function fingerprint(page: Page) {
  return page.evaluate(() => ({
    h: document.body ? document.body.scrollHeight : -1,
    n: document.querySelectorAll('*').length,
    img: document.images.length,
    rs: document.readyState,
  }));
}

async function awaitReadiness(page: Page) {
  const t0 = Date.now();
  const deadline = t0 + READINESS_BUDGET_MS;
  let gatedAt: number | null = null;
  let quiescedAt: number | null = null;

  while (Date.now() < deadline) {
    if ((await fingerprint(page)).rs === 'complete') {
      gatedAt = Date.now() - t0;
      break;
    }
    await page.waitForTimeout(100);
  }

  if (gatedAt !== null) {
    let prev: Awaited<ReturnType<typeof fingerprint>> | null = null;
    while (Date.now() < deadline) {
      await page.waitForTimeout(250);
      const f = await fingerprint(page);
      if (prev && prev.h === f.h && prev.n === f.n && prev.img === f.img && prev.rs === f.rs) {
        quiescedAt = Date.now() - t0;
        break;
      }
      prev = f;
    }
  }

  return { gatedAt, quiescedAt, degraded: quiescedAt === null };
}

async function stabilise(page: Page) {
  // lazy-load trigger: scroll the whole page, then return to the top so that
  // viewport coordinates equal document coordinates for every measurement
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(500);

  await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined);

  // freeze(): four layers, run immediately before capture (ADR 0001)
  await page.addStyleTag({
    content:
      '*, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }',
  });
  await page.evaluate(() => {
    document.getAnimations?.().forEach((a) => {
      a.pause();
      try {
        a.currentTime = 0;
      } catch {
        /* some animations reject a currentTime write */
      }
    });
    for (let i = 1; i < 9999; i++) {
      clearInterval(i);
      clearTimeout(i);
    }
    window.requestAnimationFrame = (() => 0) as typeof window.requestAnimationFrame;
  });
  await page.waitForTimeout(200);
}

// --- annotation ---------------------------------------------------------------

const OVERLAY_ID = '__layout_audit_overlay__';

async function annotate(page: Page, box: { x: number; y: number; width: number; height: number }) {
  await page.evaluate(
    ({ id, b }) => {
      document.getElementById(id)?.remove();
      const d = document.createElement('div');
      d.id = id;
      d.style.cssText = [
        'position:absolute',
        `left:${b.x}px`,
        `top:${b.y}px`,
        `width:${Math.max(b.width, 2)}px`,
        `height:${Math.max(b.height, 2)}px`,
        'border:3px solid #e5352b',
        'box-shadow:0 0 0 2px rgba(255,255,255,.9)',
        'pointer-events:none',
        'z-index:2147483647',
      ].join(';');
      document.body.appendChild(d);
    },
    { id: OVERLAY_ID, b: box },
  );
}

async function clearAnnotation(page: Page) {
  await page.evaluate((id) => document.getElementById(id)?.remove(), OVERLAY_ID);
}

// --- driver --------------------------------------------------------------------

async function main() {
  await mkdir(join(OUT, 'crops'), { recursive: true });

  const snapshots: PageSnapshot[] = [];
  const findings: Finding[] = [];
  const crops = new Map<string, string>(); // finding id -> crop filename
  const cropBudget = new Map<string, number>(); // `${rule}|${device}|${shape}` -> used
  const ruleBudget = new Map<string, number>(); // `${rule}|${device}` -> used

  for (const vp of VIEWPORTS) {
    const browserType = vp.engine === 'chromium' ? chromium : webkit;
    const browser: Browser = await browserType.launch();
    const ctx: BrowserContext = await browser.newContext(vp.use as Parameters<Browser['newContext']>[0]);

    for (const target of PAGES) {
      const url = BASE + target.path;
      const page = await ctx.newPage();
      process.stdout.write(`${vp.id.padEnd(17)} ${target.name.padEnd(17)} `);

      try {
        await page.goto(url, { waitUntil: 'commit', timeout: 60_000 });
        const readiness = await awaitReadiness(page);
        await stabilise(page);

        const measured = await page.evaluate(measureInPage);
        const snap: PageSnapshot = {
          url,
          title: measured.title,
          device: vp.id,
          engine: vp.engine,
          authMode: 'anonymous',
          capturedAt: new Date().toISOString(),
          viewport: measured.viewport,
          doc: measured.doc,
          degraded: readiness.degraded,
          readiness: { gatedAt: readiness.gatedAt, quiescedAt: readiness.quiescedAt },
          elements: measured.elements,
        };
        snapshots.push(snap);

        const pageFindings = runRules(snap);
        findings.push(...pageFindings);

        let cropped = 0;
        for (const f of pageFindings) {
          // One crop per distinct structural shape, not per finding. Offline
          // analysis showed 1041 tap-target findings collapse into 103 shapes,
          // so sampling by finding buries the variety under one repeated cluster.
          const key = `${f.rule}|${f.device}|${shapeOf(f.selector)}`;
          const used = cropBudget.get(key) ?? 0;
          if (used >= 1) continue;
          if ((ruleBudget.get(`${f.rule}|${f.device}`) ?? 0) >= CROPS_PER_RULE_PER_DEVICE) continue;
          if (crops.has(f.id)) continue;

          // Every crop gets a minimum amount of surrounding page, centred on the
          // element. A 72x72 crop of a flagged icon is unjudgeable out of context,
          // and judging by eye is the entire point of this prototype.
          const MIN_W = 360;
          const MIN_H = 240;
          const pad = 24;
          const b = f.boundingBox;
          const w = Math.min(snap.doc.scrollW, Math.max(MIN_W, b.width + pad * 2));
          const h = Math.min(1200, Math.max(MIN_H, b.height + pad * 2));
          const cx = b.x + b.width / 2;
          const cy = b.y + Math.max(b.height, 2) / 2;
          const clip = {
            x: Math.max(0, Math.min(snap.doc.scrollW - w, cx - w / 2)),
            y: Math.max(0, Math.min(Math.max(0, snap.doc.scrollH - h), cy - h / 2)),
            width: w,
            height: h,
          };
          if (clip.width < 4 || clip.height < 4) continue;

          try {
            await annotate(page, f.boundingBox);
            const file = `${f.id}.png`;
            await page.screenshot({ path: join(OUT, 'crops', file), fullPage: true, clip });
            await clearAnnotation(page);
            crops.set(f.id, file);
            cropBudget.set(key, used + 1);
            const rk = `${f.rule}|${f.device}`;
            ruleBudget.set(rk, (ruleBudget.get(rk) ?? 0) + 1);
            cropped++;
          } catch {
            await clearAnnotation(page).catch(() => undefined);
          }
        }

        console.log(
          `${String(pageFindings.length).padStart(4)} findings, ${cropped} crops` +
            `${readiness.degraded ? '  [DEGRADED]' : ''}`,
        );
      } catch (err) {
        console.log(`FAILED: ${(err as Error).message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }

    await browser.close();
  }

  await writeFile(join(OUT, 'snapshots.json'), JSON.stringify(snapshots), 'utf8');
  await writeFile(
    join(OUT, 'findings.json'),
    JSON.stringify({ findings, crops: Object.fromEntries(crops) }, null, 2),
    'utf8',
  );

  console.log(`\n${snapshots.length} snapshots, ${findings.length} findings, ${crops.size} crops`);
  console.log(`written to ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
