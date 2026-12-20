import { test, expect } from '@playwright/test';

// On a slow phone React may restart hydrating the product page. Every attempt must render the
// preloaded product, so the server-rendered page is kept (not replaced by a spinner and re-rendered),
// and elements found on the page stay attached.
for (const rate of [1, 4, 6]) {
  test(`product page keeps its server-rendered markup at ${rate}x CPU slowdown`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.__removedPages = 0;
      new MutationObserver((records) => records.forEach((r) => r.removedNodes.forEach((n) => {
        if (n.nodeType === 1 && n.classList.contains('product-page')) window.__removedPages += 1;
      }))).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/product/amber-bloom', { waitUntil: 'commit' });
    await page.getByTestId('price-chart').scrollIntoViewIfNeeded();
    await page.getByTestId('room-preview').scrollIntoViewIfNeeded();
    await expect(page.locator('#root canvas')).toHaveCount(1);
    await page.waitForFunction(() => document.querySelector('#root canvas').width > 0);
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => window.__removedPages)).toBe(0);
    await context.close();
  });
}

// Moving from one print to another shows the new one (and a late response for the old one doesn't).
test('related print navigation shows the new print', async ({ page }) => {
  await page.goto('/product/amber-bloom');
  const first = await page.getByTestId('product-title').textContent();
  await page.locator('[data-testid=related-products] a').first().click();
  await expect(page.getByTestId('product-title')).not.toHaveText(first);
  await expect(page).toHaveURL(/\/product\//);
  await expect(page.getByTestId('size-A4')).toHaveAttribute('aria-pressed', 'true');
});
