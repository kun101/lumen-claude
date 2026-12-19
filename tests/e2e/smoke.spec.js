import { test, expect } from '@playwright/test';

test('home page shows the hero, featured carousel and new arrivals', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Art that slows the room down' })).toBeVisible();
  await expect(page.getByTestId('featured-carousel')).toBeVisible();
  await expect(page.getByTestId('new-arrivals').getByTestId('product-card')).toHaveCount(8);
});

test('shop search filters the catalogue', async ({ page }) => {
  await page.goto('/shop');
  await expect(page.getByTestId('results-count')).toHaveText('36 prints');
  await page.getByTestId('search-input').fill('lagoon');
  await expect(page.getByTestId('results-count')).not.toHaveText('36 prints');
  const count = await page.getByTestId('product-card').count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(36);
});

test('adding a print to the cart updates the cart count', async ({ page }) => {
  await page.goto('/product/amber-bloom');
  await expect(page.getByTestId('product-title')).toHaveText('Amber Bloom');
  await page.getByTestId('size-A3').click();
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');
});

test('checkout places an order', async ({ page }) => {
  await page.goto('/product/amber-bloom');
  await page.getByTestId('add-to-cart').click();
  await page.getByTestId('cart-link').click();
  await expect(page.getByTestId('cart-line')).toHaveCount(1);
  await page.getByTestId('checkout-button').click();
  await expect(page.getByTestId('order-id')).toHaveText(/^LP-\d{6}$/);
});

test('API returns the full catalogue', async ({ request }) => {
  const res = await request.get('/api/products');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.total).toBe(36);
  expect(body.products[0]).toHaveProperty('reviews');
});
