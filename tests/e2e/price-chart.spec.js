import { test, expect } from '@playwright/test';

// The price chart is built when it comes near the window (src/pages/Product.jsx): on a phone, where it
// starts below the fold, it is drawn once a visitor scrolls to it, whether gradually or in one jump.
async function chartIsDrawn(page) {
  return page.locator('[data-testid=price-chart] canvas').evaluate((canvas) => {
    if (!canvas.width || !canvas.height) return false;
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return true;
    return false;
  });
}

test('price chart is drawn after jumping to it on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/product/amber-bloom');
  await page.getByTestId('price-chart').scrollIntoViewIfNeeded();
  await expect.poll(() => chartIsDrawn(page)).toBe(true);
  await context.close();
});

test('price chart is drawn while scrolling down gradually on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/product/amber-bloom');
  await page.waitForLoadState('networkidle');
  for (let y = 0; y < 2000; y += 200) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(50);
  }
  await page.getByTestId('price-chart').scrollIntoViewIfNeeded();
  await expect.poll(() => chartIsDrawn(page)).toBe(true);
  await context.close();
});

test('price chart is drawn on a desktop screen', async ({ page }) => {
  await page.goto('/product/amber-bloom');
  await page.getByTestId('price-chart').scrollIntoViewIfNeeded();
  await expect.poll(() => chartIsDrawn(page)).toBe(true);
});
