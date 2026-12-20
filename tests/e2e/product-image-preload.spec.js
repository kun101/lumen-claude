import { test, expect } from '@playwright/test';

// The product page preloads its main image from the top of <head> (src/entry-server.jsx): at every
// viewport width exactly one preload applies, and it is the file the page then shows.
for (const width of [300, 412, 450, 600, 1024, 1440]) {
  test(`product page preloads the main image it shows at ${width} px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const requested = [];
    page.on('request', (r) => {
      if (/\/assets\/img\/amber-bloom-\d+\./.test(r.url())) requested.push(new URL(r.url()).pathname);
    });
    await page.goto('/product/amber-bloom');
    const image = page.getByTestId('product-image').first();
    await expect(image).toHaveJSProperty('complete', true);
    const shown = new URL(await image.evaluate((img) => img.currentSrc)).pathname;
    const preloads = await page.evaluate(() =>
      [...document.querySelectorAll('link[rel="preload"][as="image"]')]
        .filter((l) => /amber-bloom/.test(l.href) && (!l.media || matchMedia(l.media).matches))
        .map((l) => new URL(l.href).pathname),
    );
    expect(preloads).toEqual([shown]);
    expect(requested.filter((p) => p === shown)).toHaveLength(1);
    await context.close();
  });
}
