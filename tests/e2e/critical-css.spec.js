import { test, expect } from '@playwright/test';

test('server-rendered pages inline their critical CSS and load the stylesheet without blocking', async ({ request }) => {
  const res = await request.get('/shop');
  const html = await res.text();
  const critical = html.match(/<style>((?:(?!<\/style>)[\s\S])*)<\/style><link rel="stylesheet"[^>]* media="print" onload="this.media='all'" data-lumen-css>/);
  expect(critical).not.toBeNull();
  expect(critical[1]).toContain('.product-card');
  expect(html).not.toContain('window.__LUMEN_DATA__=');
});

test('the page data endpoint returns the startup data of a page', async ({ request }) => {
  const res = await request.get('/page-data.json?path=%2Fproduct%2Famber-bloom');
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  expect(data.productSlug).toBe('amber-bloom');
  expect(data.product.title).toBe('Amber Bloom');
  expect(data.products.length).toBe(36);
  expect((await request.get('/page-data.json?path=nope')).status()).toBe(400);
});

test('the app takes over a server-rendered page once the stylesheet has loaded', async ({ page }) => {
  await page.goto('/product/amber-bloom');
  await expect(page.locator('link[data-lumen-css]')).toHaveAttribute('media', 'all');
  await page.getByTestId('size-A3').click();
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');
});
