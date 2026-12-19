// Speed check of the production build, measured the way the performance lab does it:
//  - Lighthouse, mobile profile (simulated slow 4G, 4x CPU slowdown), fresh browser per run:
//    FCP, LCP, Speed Index, TBT, CLS
//  - INP: the slowest interaction in a scripted flow per page, with 4x CPU slowdown
//
//   npm run build && npm run perf
//   npm run perf -- --runs 5 --pages /,/shop
//   npm run perf -- --no-inp                         (Lighthouse only)
//   npm run perf -- --url http://localhost:3000      (measure an already running server)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']] : acc), []),
);
const runs = Number(args.runs || 1);
const pages = (args.pages || '/,/shop,/product/amber-bloom').split(',');
const measureInp = args['no-inp'] !== 'true';

async function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  try {
    const { chromium } = await import('@playwright/test');
    const p = chromium.executablePath();
    if (p && fs.existsSync(p)) return p;
  } catch {
    // fall back to chrome-launcher's own search
  }
  return undefined;
}

async function waitFor(url, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server did not start at ${url}`);
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------
// INP flows: the interactions the performance lab scripts on each page.

async function click(page, testId) {
  const el = page.getByTestId(testId).first();
  await el.scrollIntoViewIfNeeded();
  await pause(300);
  await el.click();
  await pause(700);
}

async function type(page, testId, text) {
  await click(page, testId);
  await page.keyboard.type(text, { delay: 180 });
  await pause(600);
}

const FLOWS = {
  '/': async (page) => {
    await click(page, 'carousel-next');
    await click(page, 'carousel-next');
    await type(page, 'newsletter-email', 'reader@lumen.test');
  },
  '/shop': async (page) => {
    await type(page, 'search-input', 'sea');
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Backspace');
      await pause(250);
    }
    await pause(500);
    await click(page, 'category-geometric');
    const sort = page.getByTestId('sort-select');
    await sort.scrollIntoViewIfNeeded();
    await sort.focus();
    await page.keyboard.press('ArrowDown');
    await pause(700);
    await click(page, 'category-geometric');
  },
  '/product/amber-bloom': async (page) => {
    await click(page, 'size-A3');
    await click(page, 'add-to-cart');
    await click(page, 'show-all-reviews');
  },
};

// Event Timing entries grouped by interaction; with fewer than 50 interactions INP is the slowest one.
function observeInteractions() {
  window.__interactions = new Map();
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (!e.interactionId) continue;
      const prev = window.__interactions.get(e.interactionId);
      if (!prev || e.duration > prev.duration) window.__interactions.set(e.interactionId, { name: e.name, duration: e.duration });
    }
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
}

async function inpRun(browser, url, flow) {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: false });
  try {
    const page = await context.newPage();
    await page.addInitScript(observeInteractions);
    // The promo banner is dismissed so it doesn't appear mid-flow; Lighthouse covers it.
    await page.addInitScript(() => localStorage.setItem('lumen-promo-dismissed', '1'));
    await page.goto(url, { waitUntil: 'load', timeout: 120_000 });
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
    await pause(1500);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await flow(page);
    await pause(1000);
    const interactions = await page.evaluate(() => [...window.__interactions.values()]);
    return interactions.length ? Math.max(...interactions.map((i) => i.duration)) : 0;
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------------------------

let server;
let base = args.url;
if (!base) {
  if (!fs.existsSync('dist/index.html')) {
    console.error('No build found: run `npm run build` first.');
    process.exit(1);
  }
  const port = Number(args.port || 4180);
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  base = `http://localhost:${port}`;
  await waitFor(base);
}

const executable = await chromePath();
const rows = [];
try {
  for (const path of pages) {
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const chrome = await chromeLauncher.launch({ chromePath: executable, chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'] });
      try {
        const { lhr } = await lighthouse(base + path, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
        const a = lhr.audits;
        samples.push({
          score: Math.round(lhr.categories.performance.score * 100),
          fcp: a['first-contentful-paint'].numericValue,
          lcp: a['largest-contentful-paint'].numericValue,
          tbt: a['total-blocking-time'].numericValue,
          cls: a['cumulative-layout-shift'].numericValue,
          si: a['speed-index'].numericValue,
          kb: a['total-byte-weight'].numericValue / 1024,
        });
      } finally {
        await chrome.kill();
      }
    }
    const m = (k) => median(samples.map((s) => s[k]));
    rows.push({ page: path, score: m('score'), 'FCP ms': Math.round(m('fcp')), 'LCP ms': Math.round(m('lcp')), 'SI ms': Math.round(m('si')), 'TBT ms': Math.round(m('tbt')), CLS: +m('cls').toFixed(3), 'INP ms': '–', 'weight KB': Math.round(m('kb')) });
  }

  if (measureInp && pages.some((p) => FLOWS[p])) {
    let browser;
    try {
      const { chromium } = await import('@playwright/test');
      browser = await chromium.launch({ executablePath: executable, headless: true });
    } catch (err) {
      console.warn(`INP skipped: could not start a browser (${err.message.split('\n')[0]}). Install one with \`npx playwright install chromium\` or set CHROME_PATH.`);
    }
    if (browser) {
      try {
        for (const row of rows) {
          const flow = FLOWS[row.page];
          if (!flow) continue;
          const samples = [];
          for (let i = 0; i < runs; i++) samples.push(await inpRun(browser, base + row.page, flow));
          row['INP ms'] = Math.round(median(samples));
        }
      } finally {
        await browser.close();
      }
    }
  }
} finally {
  server?.kill();
}
console.log(`Mobile speed check, median of ${runs} run(s) against ${base} (lower is better, except score)`);
console.table(rows);
