import { test, expect } from '@playwright/test';

// Server-rendered pages preload the icon fonts of the Font Awesome styles their markup uses (see
// build/purge-css.js and server/render.js): each preloaded font is used, and none is fetched twice.
const PAGES = { '/': ['solid', 'regular', 'brands'], '/product/amber-bloom': ['solid', 'regular', 'brands'], '/no-such-page': ['solid', 'brands'], '/cart': [] };

for (const [path, styles] of Object.entries(PAGES)) {
  test(`${path} preloads the icon fonts it uses`, async ({ page }) => {
    const fonts = [];
    const warnings = [];
    page.on('request', (r) => {
      if (r.url().endsWith('.woff2')) fonts.push(new URL(r.url()).pathname);
    });
    page.on('console', (m) => {
      if (/preload/i.test(m.text())) warnings.push(m.text());
    });
    await page.goto(path);
    const preloaded = await page.locator('link[rel="preload"][data-lumen-icons]').evaluateAll((links) => links.map((l) => [l.dataset.lumenIcons, new URL(l.href).pathname]));
    expect(preloaded.map(([style]) => style)).toEqual(styles);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3500); // Chrome warns about unused preloads a few seconds after load.
    for (const [, href] of preloaded) expect(fonts.filter((f) => f === href)).toHaveLength(1);
    expect(new Set(fonts).size).toBe(fonts.length);
    expect(warnings).toEqual([]);
  });
}
